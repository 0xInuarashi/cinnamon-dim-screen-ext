const Applet = imports.ui.applet;
const PopupMenu = imports.ui.popupMenu;
const Settings = imports.ui.settings;
const GLib = imports.gi.GLib;

const MIN_BRIGHTNESS = 0.1;

class ReduceWhitePointApplet extends Applet.IconApplet {

    constructor(metadata, orientation, panelHeight, instanceId) {
        super(orientation, panelHeight, instanceId);

        this._uuid = metadata.uuid;

        this.set_applet_icon_symbolic_name("display-brightness-symbolic");
        this.set_applet_tooltip("Reduce White Point");

        this.settings = new Settings.AppletSettings(this, this._uuid, instanceId);
        this.settings.bind("brightness", "brightness", this._onSettingsChanged.bind(this));
        this.settings.bind("step-size", "stepSize");

        this.menuManager = new PopupMenu.PopupMenuManager(this);
        this.menu = new Applet.AppletPopupMenu(this, orientation);
        this.menuManager.addMenu(this.menu);

        this._buildMenu();
        this._applyBrightness();
    }

    _buildMenu() {
        let header = new PopupMenu.PopupMenuItem("Reduce White Point", { reactive: false });
        this.menu.addMenuItem(header);

        this._slider = new PopupMenu.PopupSliderMenuItem(this._toSlider(this.brightness));
        this._slider.connect("value-changed", (slider, value) => {
            this.brightness = this._fromSlider(value);
            this._applyBrightness();
        });
        this.menu.addMenuItem(this._slider);

        this._label = new PopupMenu.PopupMenuItem("", { reactive: false });
        this.menu.addMenuItem(this._label);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        let resetItem = new PopupMenu.PopupMenuItem("Reset to Full Brightness");
        resetItem.connect("activate", () => {
            this.brightness = 1.0;
            this._slider.setValue(1.0);
            this._applyBrightness();
        });
        this.menu.addMenuItem(resetItem);
    }

    // Map brightness (0.1–1.0) to slider (0–1)
    _toSlider(brightness) {
        return (brightness - MIN_BRIGHTNESS) / (1.0 - MIN_BRIGHTNESS);
    }

    // Map slider (0–1) to brightness (0.1–1.0)
    _fromSlider(value) {
        return MIN_BRIGHTNESS + value * (1.0 - MIN_BRIGHTNESS);
    }

    _getConnectedOutputs() {
        try {
            let [ok, stdout] = GLib.spawn_command_line_sync("xrandr --query");
            let output = new TextDecoder().decode(stdout);
            let outputs = [];
            let lines = output.split("\n");
            for (let i = 0; i < lines.length; i++) {
                if (lines[i].indexOf(" connected") !== -1) {
                    outputs.push(lines[i].split(" ")[0]);
                }
            }
            return outputs;
        } catch (e) {
            global.logError(this._uuid + ": " + e);
            return [];
        }
    }

    _applyBrightness() {
        let outputs = this._getConnectedOutputs();
        let val = this.brightness.toFixed(2);
        for (let i = 0; i < outputs.length; i++) {
            try {
                GLib.spawn_command_line_sync(
                    "xrandr --output " + outputs[i] + " --brightness " + val
                );
            } catch (e) {
                global.logError(this._uuid + ": " + e);
            }
        }
        this._updateUI();
    }

    _updateUI() {
        let pct = Math.round(this.brightness * 100);
        if (this._label) {
            this._label.label.set_text("Brightness: " + pct + "%");
        }
        this.set_applet_tooltip("Brightness: " + pct + "%");
    }

    _onSettingsChanged() {
        if (this._slider) {
            this._slider.setValue(this._toSlider(this.brightness));
        }
        this._applyBrightness();
    }

    on_applet_clicked() {
        this.menu.toggle();
    }

    on_applet_scroll(event) {
        let direction = event.get_scroll_direction();
        let step = this.stepSize || 0.05;

        if (direction === 0) { // Up — brighter
            this.brightness = Math.min(1.0, this.brightness + step);
        } else if (direction === 1) { // Down — dimmer
            this.brightness = Math.max(MIN_BRIGHTNESS, this.brightness - step);
        }

        if (this._slider) {
            this._slider.setValue(this._toSlider(this.brightness));
        }
        this._applyBrightness();
    }

    on_applet_removed_from_panel() {
        let outputs = this._getConnectedOutputs();
        for (let i = 0; i < outputs.length; i++) {
            try {
                GLib.spawn_command_line_sync(
                    "xrandr --output " + outputs[i] + " --brightness 1.00"
                );
            } catch (e) {
                // ignore cleanup errors
            }
        }
        if (this.settings) {
            this.settings.finalize();
        }
    }
}

function main(metadata, orientation, panelHeight, instanceId) {
    return new ReduceWhitePointApplet(metadata, orientation, panelHeight, instanceId);
}
