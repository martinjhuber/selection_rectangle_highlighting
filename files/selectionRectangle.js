/* Selection Rectangle Highlighting v3.0
 * Main JS file
 * Author: Martin Huber (mjh.at)
 */

/** Base64-encoded icon32.png (embedded to avoid extension:// load restrictions) */
var SRH_ICON32_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAeUExURQAAAP/4aXh0MZaPAM3uN4fnh6+8GT9sP2BwGQAAALHpVh0AAAAKdFJOU////////////wCyzCzPAAAACXBIWXMAAA7DAAAOwwHHb6hkAAAAmklEQVQ4T72S2w7DIAxDExrY+v8/PKcxLVBNFRraefADdpVLI47qqPuJSEpJFdJqH9AbcwG+DdAFz4Hfe1g5xQbMQn2bObu2gVKKGQT6AjlDkDhLbDCCN74O5gJ0wRXwPp4CdMFVwoyul6ALvgRWTFGPDQY4tJsCxKHGguuaK+1vwXJHUIIu+EOAbwMzgRVN8sxa7QLHBnsV+QD7JRCrXg6vNQAAAABJRU5ErkJggg==";

var selectionRectangle;

if (!selectionRectangle) {

    /** Handles persisting and restoring color and options in sessionStorage (per-tab, no extra permissions). */
    class SRHColorStorage {
        static KEY_LAST_COLOR = "srh_last_color";
        static KEY_LAST_CUSTOM_HEX = "srh_last_custom_hex";
        static KEY_PERMANENT_MODE = "srh_permanent_mode";
        static VALID_COLORS = ["yellow", "blue", "green", "red", "white", "black", "custom"];

        save (color, customColorHex) {
            try {
                sessionStorage.setItem(SRHColorStorage.KEY_LAST_COLOR, color);
                if (color === "custom" && customColorHex) {
                    sessionStorage.setItem(SRHColorStorage.KEY_LAST_CUSTOM_HEX, customColorHex);
                }
            } catch (e) {}
        }

        savePermanentMode (isPermanent) {
            try {
                sessionStorage.setItem(SRHColorStorage.KEY_PERMANENT_MODE, isPermanent ? "true" : "false");
            } catch (e) {}
        }

        load () {
            let color = null;
            let customColorHex = null;
            let permanentMode = false;
            try {
                color = sessionStorage.getItem(SRHColorStorage.KEY_LAST_COLOR);
                if (SRHColorStorage.VALID_COLORS.indexOf(color) === -1) color = null;
                let hex = sessionStorage.getItem(SRHColorStorage.KEY_LAST_CUSTOM_HEX);
                if (hex && /^#?[0-9A-Fa-f]{6}$/.test(hex.replace(/^#/, ""))) {
                    customColorHex = hex.startsWith("#") ? hex : "#" + hex;
                }
                let stored = sessionStorage.getItem(SRHColorStorage.KEY_PERMANENT_MODE);
                permanentMode = stored === "true";
            } catch (e) {}
            return { color: color, customColorHex: customColorHex, permanentMode: permanentMode };
        }
    }

    class SelectionRectangle {
        
        constructor (canvasElementId, optionsElementId) {
            this.canvasElementId = canvasElementId;
            this.optionsElementId = optionsElementId;

            this.activeColor = null;
            this.canvas = null;
            this.startX = null, this.startY = null, this.isDraw = false;
            this.permanentSelectionBoxes = [];
            this.customColorHex = "#CC66FF";
            this.colorStorage = new SRHColorStorage();
        }

        setColor (color) {
            switch (color) {
                case 'blue':
                    this.setRectRGBA(0, 100, 255, 0.22, 0.5);
                    break;
                case 'green':
                    this.setRectRGBA(0, 255, 0, 0.25, 0.65);
                    break;
                case 'red':
                    this.setRectRGBA(255, 0, 25, 0.22, 0.6);
                    break;
                case 'white':
                    this.setRectRGBA(255, 255, 255, 0.2, 0.6);
                    break;
                case 'black':
                    this.setRectRGBA(0, 0, 0, 0.2, 0.6);
                    break;
                case 'custom':
                    let {r, g, b} = this.getRGBfromHex(this.customColorHex);
                    this.setRectRGBA(r, g, b, 0.25, 0.65);
                    this.updateCustomButtonColor(this.customColorHex);
                    break;
                default:
                    this.setRectRGBA(255, 230, 0, 0.2, 0.6);
                    color = 'yellow';
            }

            let elems = document.getElementsByClassName("srh_color_button");
            Array.from(elems).forEach(elem => {
                elem.className = elem.className.replace(" srh_active", "");
            });
            let btn = document.getElementById("srh_color_"+color);
            if (btn) btn.className += " srh_active";

            this.activeColor = color;

            this.colorStorage.save(color, color === "custom" ? this.customColorHex : undefined);
        }

        getRGBfromHex (hex) {
            let r = 0, g = 0, b = 0;
            hex = hex.replace(/^#/, "");
            if (hex.length === 6 && /^[0-9A-Fa-f]{6}$/.test(hex)) {
                r = parseInt(hex.slice(0, 2), 16);
                g = parseInt(hex.slice(2, 4), 16);
                b = parseInt(hex.slice(4, 6), 16);
            }
            return {r: r, g: g, b: b};
        }

        luminance (hex) {
            let {r, g, b} = this.getRGBfromHex(hex);
            return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 256; 
        }

        updateCustomButtonColor (hex) {
            let btn = document.getElementById("srh_color_custom");
            btn.style.backgroundColor = hex;
            let icon = btn.querySelector(".srh_custom_icon");
            if (icon) icon.style.color = this.luminance(hex) < 0.45 ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)";
        }

        openCustomColorPicker () {
            this.setColor('custom');
        }

        setBadge (text, color) {
            chrome.runtime.sendMessage({
                srh_action: { 
                    type: "set_badge",
                    text: text,
                    color: color,
                }
            });
        }

        updateBadge (color) {
            if (!color) {
                color = null;
            }
            let text = "";

            if (this.isEnabled()) {
                if (this.isPermanentMode()) {
                    text = "perm"
                } else {
                    text = "on";
                }
            }

            this.setBadge(text, color);
        }

        setRectRGBA (r, g, b, bgTransparency, borderTransparency) {
            let base = "rgba("+r+","+g+","+b+",";
            this.rectangleBackgroundColor = base + bgTransparency + ")";
            this.rectangleBorderColor = base + borderTransparency + ")";
            this.updateBadge({r: r, g: g, b: b});
        }

        createCanvas () {
            let canvas = document.createElement('canvas');
            canvas.id = this.canvasElementId;
            canvas.className = 'srh_canvas';
            
            canvas.addEventListener('mousedown', e => this.mouseEvent('down', e) );
            canvas.addEventListener('mousemove', e => this.mouseEvent('move', e) );
            canvas.addEventListener('mouseup', e => this.mouseEvent('up', e) );
            this.canvasDocMove = e => { if (this.isDraw) this.mouseEvent('move', e); };
            this.canvasDocUp = e => { if (this.isDraw) this.mouseEvent('up', e); };
            document.addEventListener('mousemove', this.canvasDocMove);
            document.addEventListener('mouseup', this.canvasDocUp);
            
            document.body.appendChild(canvas);
            this.canvas = canvas;
            this.canvasResize();
        }

        clearCanvas () {
            if (!this.canvas) return;
            let context = this.canvas.getContext("2d");
            context.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.drawPermanentSelectionBoxes();
        }

        getViewportScale () {
            return (window.visualViewport && window.visualViewport.scale) || 1;
        }


        getBoxInCurrentScale (box) {
            let scrollLeft = document.documentElement.scrollLeft;
            let scrollTop = document.documentElement.scrollTop;
            let currentScale = this.getViewportScale();
            let storedScale = box.scale != null ? box.scale : 1;
            let ratio = currentScale / storedScale;
            return {
                sX: box.sX * ratio - scrollLeft,
                sY: box.sY * ratio - scrollTop,
                eX: box.eX * ratio - scrollLeft,
                eY: box.eY * ratio - scrollTop,
            };
        }

        drawPermanentSelectionBoxes () {
            for (let box of this.permanentSelectionBoxes) {
                let { sX, sY, eX, eY } = this.getBoxInCurrentScale(box);
                this.drawBox(sX, sY, eX, eY, box.bgColor, box.borderColor);
            }
        }

        drawBox (sX, sY, eX, eY, bgColor, borderColor) {
            if (!this.canvas) return;

            let context = this.canvas.getContext("2d");
            context.fillStyle = bgColor;
            context.fillRect(sX+0.5, sY+0.5, eX-sX, eY-sY);
            context.strokeStyle = borderColor;
            context.lineWidth = 1.0;
            context.strokeRect(sX+0.5, sY+0.5, eX-sX, eY-sY);
        }

        canvasResize () {
            if (!this.canvas) return;

            this.canvas.width = Math.min(document.documentElement.clientWidth, window.innerWidth 
                || screen.width);
            this.canvas.height = document.documentElement.clientHeight;

            this.clearCanvas();
        }

        mouseEvent (eventType, event) {
            let x = event.clientX;
            let y = event.clientY;
            if (eventType == 'down') {
                this.startX = x;
                this.startY = y;
                this.isDraw = true;
            } else if (eventType == 'move') {
                if (this.isDraw) {
                    this.clearCanvas();
                    this.drawBox(this.startX, this.startY, x, y, 
                        this.rectangleBackgroundColor, this.rectangleBorderColor);
                }
            } else if (eventType == 'up') {
                if (this.isDraw && this.isPermanentMode()) {
                    let scrollLeft = document.documentElement.scrollLeft;
                    let scrollTop = document.documentElement.scrollTop;
                    if (Math.abs(this.startX - x) <= 2 && 
                        Math.abs(this.startY - y) <= 2) {
                            // interpret this as a click rather than drawing
                            this.removePermanentBox(scrollLeft + x, scrollTop + y);
                    } else {
                        this.permanentSelectionBoxes.push({
                            sX: scrollLeft + this.startX, sY: scrollTop + this.startY,
                            eX: scrollLeft + x, eY: scrollTop + y,
                            bgColor: this.rectangleBackgroundColor,
                            borderColor: this.rectangleBorderColor,
                            scale: this.getViewportScale()
                        });
                    }
                }
                this.isDraw = false;
                this.clearCanvas();
            }
        }

        static optionsHtml = `
        <div class="srh_flap_shell" id="srh_flap_shell">
            <div class="srh_flap_slider" id="srh_flap_slider">
                <div class="srh_flap_content_wrapper" id="srh_flap_content_wrapper">
                    <div class="srh_flap_content" id="srh_flap_content">
                        <div class="srh_flap_row">
                            <img id="srh_options_heading" class="srh_flap_icon" alt="">
                            <div class="srh_colors">
                                <div class="srh_color_button srh_yellow" id="srh_color_yellow"> </div><div class="srh_color_button srh_blue" id="srh_color_blue"></div><div class="srh_color_button srh_green" id="srh_color_green"></div><div class="srh_color_button srh_red" id="srh_color_red"></div><div class="srh_color_button srh_white" id="srh_color_white"></div><div class="srh_color_button srh_black" id="srh_color_black"></div><div class="srh_color_button srh_custom" id="srh_color_custom" title="Custom color"><span class="srh_custom_icon" aria-hidden="true">✎</span><input type="color" id="srh_custom_native" class="srh_custom_native_overlay" tabindex="-1"></div>
                            </div>
                            <div class="srh_flags">
                                <input type="checkbox" id="srh_permanent" name="permanent"/>
                                <label id="srh_permanent_mode" for="srh_permanent">Keep</label>
                            </div>
                            <div class="srh_flap_controls">
                                <div class="srh_control_button srh_control_help" id="srh_help" title="Help">?</div>
                                <div class="srh_control_button srh_control_close" id="srh_close" title="Close (ESC)">&times;</div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="srh_flap_tab" id="srh_flap_tab" title="Collapse/expand options">▼</div>
            </div>
        </div>`;

        static helpHtml = `<div class="srh_modal_content"><span id="srh_modal_close" class="srh_modal_close">&times;</span><p id="srh_modal_text">...</p></div>`;

        createOptions () {
            let options = document.createElement('div');
            options.id = this.optionsElementId;
            options.setAttribute('class', 'srh_options');
            options.innerHTML = SelectionRectangle.optionsHtml;

            document.body.appendChild(options);
            this.options = options;

            this.setupColorButtons();
            this.setupFlapElements();
            this.applyFlapI18n();
            this.updateFlapTabTitle();
            this.setupFlapResize();
        }

        setupColorButtons () {
            let colors = ['yellow', 'blue', 'green', 'red', 'white', 'black'];
            for (let color of colors) {
                document.getElementById('srh_color_'+color).addEventListener('click',
                    () => this.setColor(color));
            }

            // Custom color button
            let customButton = document.getElementById('srh_color_custom');
            customButton.addEventListener('click', () => this.openCustomColorPicker());
            let nativeInput = document.getElementById('srh_custom_native');
            nativeInput.value = this.customColorHex;
            nativeInput.addEventListener('input', () => {
                this.customColorHex = nativeInput.value;
                this.setColor('custom');
            });
            nativeInput.addEventListener('change', () => {
                this.customColorHex = nativeInput.value;
                this.setColor('custom');
            });
            this.updateCustomButtonColor(this.customColorHex);
        }

        setupFlapElements () {
            document.getElementById('srh_close').addEventListener("click",
                () => this.remove());

            document.getElementById('srh_flap_tab').addEventListener('click',
                () => this.flapToggle());

            document.getElementById('srh_permanent').addEventListener('click',
                () => this.switchPermanentMode(false));

            document.getElementById('srh_help').addEventListener('click', () => {
                let helpModal = document.createElement("div");
                helpModal.id = "srh_modal";
                helpModal.setAttribute('class', 'srh_modal');
                helpModal.innerHTML = SelectionRectangle.helpHtml;
                document.body.appendChild(helpModal);
                document.getElementById('srh_modal_text').innerHTML = chrome.i18n.getMessage("help_text");
                let removeModal = () => document.body.removeChild(document.getElementById('srh_modal'));
                document.getElementById('srh_modal_close').addEventListener("click", removeModal);
            });

            document.getElementById('srh_options_heading').src = 'data:image/png;base64,' + SRH_ICON32_BASE64;
        }

        applyFlapI18n () {
            let translateInnerHtml = ["srh_permanent_mode"];
            for (let t of translateInnerHtml) {
                let el = document.getElementById('srh_'+t);
                if (el) el.innerHTML = chrome.i18n.getMessage(t);
            }

            let translateTitle = ["help", "close", "color_yellow", "color_blue", "color_green", "color_red", "color_white", "color_black", "color_custom"];
            for (let t of translateTitle) {
                let el = document.getElementById('srh_'+t);
                if (el) el.setAttribute("title", chrome.i18n.getMessage(t));
            }
        }

        setupFlapResize () {
            let shell = document.getElementById('srh_flap_shell');
            let contentWrapper = document.getElementById('srh_flap_content_wrapper');
            let updateFlapHeightVar = () => {
                if (shell && contentWrapper) shell.style.setProperty('--srh-flap-content-height', contentWrapper.offsetHeight + 'px');
            };
            updateFlapHeightVar();
            window.addEventListener('resize', updateFlapHeightVar);
        }

        flapToggle () {
            this.options.classList.toggle("srh_flap_collapsed");
            this.updateFlapTabTitle();
        }

        updateFlapTabTitle () {
            let tab = document.getElementById("srh_flap_tab");
            if (!tab) return;
            if (this.isFlapCollapsed()) {
                tab.textContent = "▼";
                tab.setAttribute("title", chrome.i18n.getMessage("expand_options"));
            } else {
                tab.textContent = "▲";
                tab.setAttribute("title", chrome.i18n.getMessage("collapse_options"));
            }
        }

        isFlapCollapsed () {
            return this.options && this.options.classList.contains("srh_flap_collapsed");
        }

        removePermanentBox (docX, docY) {
            for (let i = this.permanentSelectionBoxes.length - 1; i >= 0; --i) {
                let box = this.permanentSelectionBoxes[i];
                let { sX, sY, eX, eY } = this.getBoxInCurrentScale(box);
                let minX = Math.min(sX, eX);
                let minY = Math.min(sY, eY);
                let maxX = Math.max(sX, eX);
                let maxY = Math.max(sY, eY);

                if (minX <= docX && minY <= docY && maxX >= docX && maxY >= docY) {
                    this.permanentSelectionBoxes.splice(i, 1);
                    break;
                }
            }
        }

        removeAllPermanentBoxes () {
            this.permanentSelectionBoxes = [];
            this.clearCanvas();
        }

        switchPermanentMode (changeCheckedStatus) {
            if (changeCheckedStatus) {
                let checkbox = document.getElementById("srh_permanent");
                checkbox.checked = !checkbox.checked;
            }
            if (!this.isPermanentMode()) {
                this.removeAllPermanentBoxes();
            }
            this.colorStorage.savePermanentMode(this.isPermanentMode());
            this.updateBadge();
        }

        isPermanentMode () {
            let checkBox = document.getElementById("srh_permanent");
            return checkBox && checkBox.checked;
        }

        enable () {
            let stored = this.colorStorage.load();
            if (stored.customColorHex) {
                this.customColorHex = stored.customColorHex;
            }

            if (!document.getElementById(this.canvasElementId)) {
                this.createCanvas();
            }
            if (!document.getElementById(this.optionsElementId)) {
                this.createOptions();
            }
            if (stored.permanentMode) {
                let checkbox = document.getElementById("srh_permanent");
                if (checkbox) checkbox.checked = true;
            }
            this.setColor(stored.color || "yellow");
            this.updateBadge();
        }

        remove () {
            if (!this.canvas && !this.options) return;
            if (this.canvasDocMove) document.removeEventListener('mousemove', this.canvasDocMove);
            if (this.canvasDocUp) document.removeEventListener('mouseup', this.canvasDocUp);
            this.canvasDocMove = null;
            this.canvasDocUp = null;
            document.body.removeChild(this.canvas);
            document.body.removeChild(this.options);

            let modal = document.getElementById('srh_modal');
            if (modal) {
                document.body.removeChild(modal);
            }

            this.permanentSelectionBoxes = [];
            this.canvas = null;
            this.options = null;

            this.updateBadge();
        }

        isEnabled () {
            return this.canvas && this.options ? true : false;
        }

    }

    selectionRectangle = new SelectionRectangle('selectionRectangle_canvas','selectionRectangle_options');

    window.addEventListener("resize", () => selectionRectangle.canvasResize());
    document.addEventListener("scroll", () => selectionRectangle.clearCanvas());
    if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", () => selectionRectangle.clearCanvas());
        window.visualViewport.addEventListener("scroll", () => selectionRectangle.clearCanvas());
    }

    document.body.addEventListener("keypress", (e) => {
        if (selectionRectangle.isEnabled()) {
            e.stopImmediatePropagation();
        }
    });

    document.body.addEventListener("keyup", (e) => {
        if (selectionRectangle.isEnabled()) {
            e.stopImmediatePropagation();
        }
    });

    document.body.addEventListener("keydown", (e) => {
        if (!selectionRectangle.isEnabled()) {
            return;
        }

        if (e.key === "Escape") {
            selectionRectangle.remove();
            e.stopImmediatePropagation();
        } else if (e.key === "c") {
            selectionRectangle.removeAllPermanentBoxes();
            e.stopImmediatePropagation();
        } else if (e.key === "p" || e.key === "k") {
            selectionRectangle.switchPermanentMode(true);
            e.stopImmediatePropagation();
        } else if (e.key === "h") {
            selectionRectangle.flapToggle();
            e.stopImmediatePropagation();
        }

        let colorKeys = {
            "1" : "yellow",
            "2" : "blue",
            "3" : "green",
            "4" : "red",
            "5" : "white",
            "6" : "black",
            "7" : "custom"
        };

        for (let key in colorKeys) {
            if (e.key === key) {
                selectionRectangle.setColor(colorKeys[key]);
                e.stopImmediatePropagation();
                break;
            }
        }

    });

    selectionRectangle.enable();

} else {

    if (selectionRectangle.isEnabled()) {
        if (selectionRectangle.isFlapCollapsed()) {
            selectionRectangle.flapToggle();
        } else {
            selectionRectangle.remove();
        }
    } else {
        selectionRectangle.enable();
    }

}