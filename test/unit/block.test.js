import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { blockClass } from "../../src/vm/extensions/block/index.js";
import { toStageX, toStageY } from "../../src/vm/extensions/block/stage-coordinates.js";
import translations from "../../src/vm/extensions/block/translations.json";
import entryTranslations from "../../src/gui/lib/libraries/extensions/entry/translations.json";

const ROOT = path.resolve(__dirname, "../..");
const MODULE_URL = "https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs";

describe("blockClass", () => {
    const makeRuntime = (mirror = true) => ({
        formatMessage: function (msg) {
            return msg.default;
        },
        ioDevices: { video: { mirror } }
    });

    // A body whose 33 landmarks all sit at the given normalized position.
    const body = (x, y, visibility) =>
        Array.from({ length: 33 }, () => (
            typeof visibility === "number" ? { x, y, z: 0, visibility } : { x, y, z: 0 }
        ));

    // A renderer and a document that record what the overlay draws.
    const makeDrawingRuntime = () => {
        const calls = { arc: 0, lineTo: 0, clearRect: 0 };
        const ctx = {
            clearRect: () => { calls.clearRect++; },
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => { calls.lineTo++; },
            stroke: () => {},
            fill: () => {},
            arc: () => { calls.arc++; }
        };
        const runtime = makeRuntime(false);
        runtime.renderer = {
            createBitmapSkin: jest.fn(() => 7),
            createDrawable: jest.fn(() => 8),
            updateDrawableSkinId: jest.fn(),
            updateBitmapSkin: jest.fn()
        };
        runtime.requestRedraw = jest.fn();
        global.document = {
            createElement: () => ({ width: 0, height: 0, getContext: () => ctx })
        };
        return { runtime, calls };
    };

    afterEach(() => {
        delete global.document;
    });

    test("should create an instance of blockClass", () => {
        const block = new blockClass(makeRuntime());
        expect(block).toBeInstanceOf(blockClass);
    });

    test("getInfo returns the extension id and the body blocks in order", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        expect(info.id).toBe("aiBody");
        expect(blockClass.EXTENSION_ID).toBe("aiBody");
        expect(info.blocks.map(item => (typeof item === "object" ? item.opcode : item))).toEqual([
            "videoToggle",
            "setVideoTransparency",
            "---",
            "startDetection",
            "stopDetection",
            "setLandmarksVisible",
            "isFound",
            "isPartFound",
            "---",
            "posePosition"
        ]);
        expect(Object.keys(info.menus).sort()).toEqual(
            ["axisMenu", "posePartMenu", "showHideMenu", "videoStateMenu"]);
        expect(info.blockIconURI).toBeDefined();
        expect(info.menuIconURI).toBeDefined();
    });

    test("start, stop and found take no argument; no block asks for a kind or a number", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        const blocks = info.blocks.filter(item => typeof item === "object");
        ["startDetection", "stopDetection", "isFound"].forEach(opcode => {
            const definition = blocks.find(item => item.opcode === opcode);
            expect(Object.keys(definition.arguments || {})).toEqual([]);
            expect(definition.text).not.toMatch(/\[/);
        });
        blocks.forEach(item => {
            ["KIND", "PERSON", "NUMBER"].forEach(name => {
                expect(Object.keys(item.arguments || {})).not.toContain(name);
            });
        });
        expect(blocks.map(item => item.opcode)).not.toContain("poseCount");
        expect(info.menus.kindMenu).toBeUndefined();
    });

    test("every block has a method and every menu has an items method", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        info.blocks
            .filter(b => typeof b === "object")
            .forEach(b => {
                expect(typeof block[b.opcode]).toBe("function");
                Object.values(b.arguments || {}).forEach(arg => {
                    if (!arg.menu) return;
                    expect(info.menus[arg.menu]).toBeDefined();
                    // the default is one of the menu values
                    expect(block[info.menus[arg.menu].items]().map(item => item.value))
                        .toContain(arg.defaultValue);
                });
            });
        Object.values(info.menus).forEach(menu => {
            const items = block[menu.items]();
            expect(items.length).toBeGreaterThan(0);
            items.forEach(item => expect(typeof item.value).toBe("string"));
        });
    });

    test("the part menu lists 17 body points and accepts a number block", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const items = block.getPosePartMenu();
        expect(items).toHaveLength(17);
        expect(new Set(items.map(item => item.value)).size).toBe(17);
        expect(items[0]).toEqual({ text: "鼻", value: "0" });
        expect(items.find(item => item.text === "右手首").value).toBe("16");
        expect(info.menus.posePartMenu.acceptReporters).toBe(true);
        expect(info.menus.axisMenu.acceptReporters).toBe(false);
        expect(block.getAxisMenu().map(item => item.value)).toEqual(["x", "y"]);
        expect(block.getVideoStateMenu().map(item => item.value)).toEqual(["on", "off", "on-flipped"]);
    });

    test("every message id has en / ja / ja-Hira translations, and nothing else is translated", () => {
        const runtime = makeRuntime();
        const ids = new Set();
        runtime.formatMessage = msg => {
            ids.add(msg.id);
            return msg.default;
        };
        // formatMessage in the module is replaced by the constructor.
        const collector = new blockClass(runtime);
        const info = collector.getInfo();
        Object.values(info.menus).forEach(menu => collector[menu.items]());
        // 1 name + 8 blocks + 3 video states + 2 show/hide + 2 axes + 17 parts
        expect(ids.size).toBe(33);
        ids.forEach(id => expect(id).toMatch(/^aiBody\./));
        ["en", "ja", "ja-Hira"].forEach(locale => {
            ids.forEach(id => {
                expect(translations[locale]).toHaveProperty([id]);
            });
            // no message of the hand / face / object blocks is left over
            expect(Object.keys(translations[locale]).sort()).toEqual([...ids].sort());
        });
        expect(Object.keys(translations).sort()).toEqual(["en", "ja", "ja-Hira"]);
    });

    test("the extension is named for the body, in every language", () => {
        expect(blockClass.EXTENSION_NAME).toBe("AIカメラ（体）");
        expect(translations.ja["aiBody.name"]).toBe("AIカメラ（体）");
        expect(translations["ja-Hira"]["aiBody.name"]).toBe("AIカメラ（からだ）");
        expect(translations.en["aiBody.name"]).toBe("AI Camera Body");
        expect(entryTranslations.ja["aiBody.entry.name"]).toBe("AIカメラ（体）");
        expect(entryTranslations["ja-Hira"]["aiBody.entry.name"]).toBe("AIカメラ（からだ）");
        expect(entryTranslations.en["aiBody.entry.name"]).toBe("AI Camera Body");
        ["en", "ja", "ja-Hira"].forEach(locale => {
            expect(entryTranslations[locale]["aiBody.entry.description"]).toMatch(/MediaPipe/);
        });
        expect(translations.ja["aiBody.posePosition"]).toMatch(/^体の/);
    });

    test("the blocks say find, not detect, in Japanese", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        const text = opcode => info.blocks.find(item => item.opcode === opcode).text;
        expect(text("startDetection")).toBe("体をみつけはじめる");
        expect(text("stopDetection")).toBe("体をみつけるのをやめる");
        expect(text("setLandmarksVisible")).toBe("みつけた点を [MODE]");
        expect(text("isFound")).toBe("体がみつかった");
        expect(text("isPartFound")).toBe("体の [PART] がみつかった");
        ["startDetection", "stopDetection", "setLandmarksVisible", "isFound", "isPartFound"].forEach(opcode => {
            expect(translations.ja[`aiBody.${opcode}`]).toBe(text(opcode));
        });
        expect(translations["ja-Hira"]["aiBody.startDetection"]).toBe("からだを みつけはじめる");
        expect(translations["ja-Hira"]["aiBody.stopDetection"]).toBe("からだを みつけるのをやめる");
        expect(translations["ja-Hira"]["aiBody.setLandmarksVisible"]).toBe("みつけたてんを [MODE]");
        expect(translations["ja-Hira"]["aiBody.isFound"]).toBe("からだが みつかった");
        expect(translations["ja-Hira"]["aiBody.isPartFound"]).toBe("からだの [PART] が みつかった");
        expect(translations.en["aiBody.isPartFound"]).toBe("body [PART] found ?");
        ["ja", "ja-Hira"].forEach(locale => {
            Object.values(translations[locale]).forEach(message => expect(message).not.toMatch(/検出|けんしゅつ/));
        });
    });

    test("WASM version matches the bundled @mediapipe/tasks-vision", () => {
        const pkg = JSON.parse(fs.readFileSync(
            path.join(ROOT, "node_modules/@mediapipe/tasks-vision/package.json"), "utf-8"));
        expect(blockClass.TASKS_VISION_VERSION).toBe(pkg.version);
    });

    test("normalized coordinates convert to stage coordinates", () => {
        // not mirrored: image left edge is stage left edge
        expect(toStageX(0, false)).toBe(-240);
        expect(toStageX(1, false)).toBe(240);
        // mirrored: image left edge is stage right edge
        expect(toStageX(0, true)).toBe(240);
        expect(toStageX(1, true)).toBe(-240);
        expect(toStageX(0.5, true)).toBeCloseTo(0);
        // image top is stage top
        expect(toStageY(0)).toBe(180);
        expect(toStageY(1)).toBe(-180);
    });

    test("nothing is found and positions are empty before anything is detected", () => {
        const block = new blockClass(makeRuntime());
        expect(block.isFound()).toBe(false);
        expect(block.isFound({})).toBe(false);
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe("");
        expect(block.posePosition({ PART: "16", AXIS: "y" })).toBe("");
        expect(block.isPartFound({ PART: "0" })).toBe(false);
        expect(block.isPartFound({ PART: "16" })).toBe(false);
    });

    test("a body is found while it is detected", () => {
        const block = new blockClass(makeRuntime());
        block._setResult({ landmarks: [body(0.5, 0.5)] });
        expect(block.isFound()).toBe(true);
        // an empty result, or none at all, clears it
        block._setResult({ landmarks: [] });
        expect(block.isFound()).toBe(false);
        block._setResult({ landmarks: [body(0.5, 0.5)] });
        block._setResult(undefined);
        expect(block.isFound()).toBe(false);
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe("");
    });

    test("positions are stage coordinates of the chosen body point", () => {
        const block = new blockClass(makeRuntime(false));
        const person = body(0.5, 0.5);
        person[16] = { x: 0.25, y: 0.25, z: 0 };
        block._setResult({ landmarks: [person] });
        expect(block.posePosition({ PART: "16", AXIS: "x" })).toBe(-120);
        expect(block.posePosition({ PART: "16", AXIS: "y" })).toBe(90);
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe(0);
        // a number block in the part menu: any landmark number 0..32
        expect(block.posePosition({ PART: 16, AXIS: "x" })).toBe(-120);
        expect(block.posePosition({ PART: "32", AXIS: "y" })).toBe(0);
        expect(block.posePosition({ PART: "33", AXIS: "x" })).toBe("");
        expect(block.posePosition({ PART: "-1", AXIS: "x" })).toBe("");
    });

    test("x follows the mirrored video", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult({ landmarks: [body(0.25, 0.75)] });
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe(120);
        expect(block.posePosition({ PART: "0", AXIS: "y" })).toBe(-90);
    });

    test("the blocks use the leftmost person on the mirrored stage", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult({ landmarks: [body(0.1, 0.9), body(0.9, 0.1)] });
        // mirrored: the person at the right of the image (x 0.9) is on the left of the stage
        expect(block._detections).toHaveLength(2);
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe(-192);
        expect(block.posePosition({ PART: "0", AXIS: "y" })).toBe(144);
    });

    test("the leftmost person is the target without mirroring too", () => {
        const block = new blockClass(makeRuntime(false));
        block._setResult({ landmarks: [body(0.9, 0.1), body(0.1, 0.9)] });
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe(-192);
        expect(block.posePosition({ PART: "0", AXIS: "y" })).toBe(-144);
    });

    test("a body point that is out of view reports empty", () => {
        const block = new blockClass(makeRuntime(false));
        const person = body(0.5, 0.5, 0.9);
        person[25].visibility = 0.2;
        person[26].visibility = 0.49;
        person[27].visibility = 0.5;
        block._setResult({ landmarks: [person] });
        expect(block.posePosition({ PART: "0", AXIS: "x" })).toBe(0);
        // the knees are hidden behind the desk
        expect(block.posePosition({ PART: "25", AXIS: "x" })).toBe("");
        expect(block.posePosition({ PART: "25", AXIS: "y" })).toBe("");
        expect(block.posePosition({ PART: "26", AXIS: "x" })).toBe("");
        // exactly at the threshold counts as seen
        expect(block.posePosition({ PART: "27", AXIS: "x" })).toBe(0);
        // the body itself is still found
        expect(block.isFound()).toBe(true);
        // the result object of MediaPipe is not changed
        expect(person[25].hidden).toBeUndefined();
    });

    test("a body point is found exactly when its position is not empty", () => {
        const block = new blockClass(makeRuntime(false));
        const info = block.getInfo();
        const found = info.blocks.find(item => item.opcode === "isPartFound");
        const position = info.blocks.find(item => item.opcode === "posePosition");
        expect(found.blockType).toBe(info.blocks.find(item => item.opcode === "isFound").blockType);
        // the same menu and default as the position block
        expect(found.arguments.PART).toEqual(position.arguments.PART);
        const person = body(0.5, 0.5, 0.9);
        person[16].visibility = 0.2;
        person[27].visibility = 0.5;
        block._setResult({ landmarks: [person] });
        // the body is found, but the right wrist is out of view
        expect(block.isFound()).toBe(true);
        expect(block.isPartFound({ PART: "16" })).toBe(false);
        expect(block.isPartFound({ PART: "0" })).toBe(true);
        expect(block.isPartFound({ PART: 15 })).toBe(true);
        // every landmark number, and numbers out of range, agree with the position block
        for (let part = -1; part <= 33; part++) {
            const args = { PART: String(part), AXIS: "x" };
            expect(block.isPartFound(args)).toBe(block.posePosition(args) !== "");
        }
        expect(block.isPartFound({ PART: "33" })).toBe(false);
        // nobody is found any more
        block.stopDetection();
        expect(block.isPartFound({ PART: "0" })).toBe(false);
    });

    test("the red stop button stops the detection and leaves the video as it is", async () => {
        const { runtime, calls } = makeDrawingRuntime();
        const handlers = {};
        runtime.on = jest.fn((name, handler) => {
            handlers[name] = handler;
        });
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        runtime.ioDevices.video.disableVideo = jest.fn();
        runtime.ioDevices.video.setPreviewGhost = jest.fn();
        const block = new blockClass(runtime);
        expect(runtime.on).toHaveBeenCalledWith("PROJECT_STOP_ALL", expect.any(Function));
        const task = {};
        block._task = task;
        block._enabled = true;
        block._setResult({ landmarks: [body(0.5, 0.5, 0.9)] });
        block._drawOverlay();
        calls.arc = 0;
        handlers.PROJECT_STOP_ALL();
        // the same as the stop block: no result, no points
        expect(block._enabled).toBe(false);
        expect(block.isFound()).toBe(false);
        expect(calls.arc).toBe(0);
        // the video is not touched and the model is kept
        expect(runtime.ioDevices.video.disableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.enableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.setPreviewGhost).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.mirror).toBe(false);
        expect(block._task).toBe(task);
        // the green flag stops everything first: the start block resumes
        await block.startDetection();
        expect(block._enabled).toBe(true);
        expect(block._task).toBe(task);
    });

    test("a stop while the model is loading keeps the detection stopped until it is started again", async () => {
        const runtime = makeRuntime();
        const handlers = {};
        runtime.on = (name, handler) => {
            handlers[name] = handler;
        };
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        const block = new blockClass(runtime);
        let finish;
        const loading = new Promise(resolve => {
            finish = resolve;
        });
        block._loadTask = jest.fn(() => loading);
        const frames = [];
        global.requestAnimationFrame = jest.fn(callback => frames.push(callback));
        try {
            const first = block.startDetection();
            handlers.PROJECT_STOP_ALL();
            finish({});
            await first;
            // the loop does not start behind the stop button
            expect(block._enabled).toBe(false);
            expect(global.requestAnimationFrame).not.toHaveBeenCalled();
            await block.startDetection();
            expect(block._enabled).toBe(true);
            expect(global.requestAnimationFrame).toHaveBeenCalledTimes(1);
        } finally {
            delete global.requestAnimationFrame;
        }
    });

    test("the detected points are shown from the start", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        expect(block._landmarksVisible).toBe(true);
        // no block was used: the first result is drawn right away
        block._setResult({ landmarks: [body(0.5, 0.5, 0.9)] });
        block._drawOverlay();
        expect(runtime.renderer.createDrawable).toHaveBeenCalledWith("pen");
        expect(calls.arc).toBe(33);
        expect(calls.lineTo).toBeGreaterThan(0);
        expect(runtime.renderer.updateBitmapSkin).toHaveBeenCalled();
    });

    test("the points can be hidden and shown again", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._setResult({ landmarks: [body(0.5, 0.5, 0.9)] });
        block.setLandmarksVisible({ MODE: "hide" });
        expect(block._landmarksVisible).toBe(false);
        expect(calls.arc).toBe(0);
        block._drawOverlay();
        expect(calls.arc).toBe(0);
        block.setLandmarksVisible({ MODE: "show" });
        expect(block._landmarksVisible).toBe(true);
        expect(calls.arc).toBe(33);
        // the menu of the block starts at "hide", the useful choice
        const info = block.getInfo();
        const definition = info.blocks.find(item => item.opcode === "setLandmarksVisible");
        expect(definition.arguments.MODE.defaultValue).toBe("hide");
        expect(block.getShowHideMenu().map(item => item.value)).toEqual(["hide", "show"]);
    });

    test("points and lines of body points that are out of view are not drawn", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        const all = body(0.5, 0.5, 0.9);
        block._setResult({ landmarks: [all] });
        block._drawOverlay();
        const allLines = calls.lineTo;
        calls.arc = 0;
        calls.lineTo = 0;
        // both knees and everything below are out of view
        const seated = body(0.5, 0.5, 0.9);
        [25, 26, 27, 28, 29, 30, 31, 32].forEach(i => {
            seated[i].visibility = 0.1;
        });
        block._setResult({ landmarks: [seated] });
        block._drawOverlay();
        expect(calls.arc).toBe(25);
        expect(calls.lineTo).toBeLessThan(allLines);
        expect(calls.lineTo).toBeGreaterThan(0);
    });

    test("nothing is drawn, and no overlay is made, before a body is found", () => {
        const { runtime } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._drawOverlay();
        block.stopDetection();
        expect(runtime.renderer.createDrawable).not.toHaveBeenCalled();
    });

    test("stopping the detection clears the result and the drawing", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._enabled = true;
        block._setResult({ landmarks: [body(0.5, 0.5, 0.9)] });
        block._drawOverlay();
        calls.arc = 0;
        block.stopDetection();
        expect(block._enabled).toBe(false);
        expect(block.isFound()).toBe(false);
        expect(calls.clearRect).toBeGreaterThan(1);
        expect(calls.arc).toBe(0);
    });

    test("starting the detection turns the video on and waits for the model", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        const block = new blockClass(runtime);
        let loaded = false;
        block._loadTask = jest.fn(() => new Promise(resolve => {
            setTimeout(() => {
                loaded = true;
                resolve({});
            }, 10);
        }));
        await block.startDetection();
        expect(loaded).toBe(true);
        expect(block._enabled).toBe(true);
        expect(runtime.ioDevices.video.enableVideo).toHaveBeenCalledTimes(1);
        // the mirroring the video already had is kept
        expect(runtime.ioDevices.video.mirror).toBe(true);
    });

    test("starting the detection leaves a video that is already on alone", async () => {
        const runtime = makeRuntime(false);
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        runtime.ioDevices.video.provider = { video: {} };
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await block.startDetection();
        expect(runtime.ioDevices.video.enableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.mirror).toBe(false);
    });

    test("a refused camera does not break starting the detection", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await expect(block.startDetection()).resolves.toBeUndefined();
    });

    test("the WASM runtime and the model are read from the dist folder of the module", () => {
        const original = blockClass.extensionURL;
        try {
            expect(original).toBe(MODULE_URL);
            expect(blockClass.wasmBaseURL)
                .toBe("https://asondemita.github.io/xcx-ai-body/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL)
                .toBe("https://asondemita.github.io/xcx-ai-body/dist/models/pose_landmarker_lite.task");
            // a versioned module uses the same folder
            blockClass.extensionURL = "https://example.org/x/dist/0.1.0/aiBody.mjs";
            expect(blockClass.wasmBaseURL).toBe("https://example.org/x/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("https://example.org/x/dist/models/pose_landmarker_lite.task");
            blockClass.extensionURL = "http://localhost:8821/dist/aiBody.mjs";
            expect(blockClass.wasmBaseURL).toBe("http://localhost:8821/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("http://localhost:8821/dist/models/pose_landmarker_lite.task");
            // no dist folder to read from: the published one
            ["blob:https://example.org/1234", "https://example.org/aiBody.mjs", "", null].forEach(url => {
                blockClass.extensionURL = url;
                expect(blockClass.modelURL)
                    .toBe("https://asondemita.github.io/xcx-ai-body/dist/models/pose_landmarker_lite.task");
                expect(blockClass.wasmBaseURL)
                    .toBe("https://asondemita.github.io/xcx-ai-body/dist/tasks-vision-1.3.0/wasm");
            });
        } finally {
            blockClass.extensionURL = original;
        }
    });

    test("the WASM runtime and the model are in dist", () => {
        const dist = path.join(ROOT, "dist");
        const wasm = path.join(dist, `tasks-vision-${blockClass.TASKS_VISION_VERSION}`, "wasm");
        const source = path.join(ROOT, "node_modules/@mediapipe/tasks-vision/wasm");
        const files = fs.readdirSync(source);
        expect(files).toHaveLength(4);
        files.forEach(file => {
            expect(fs.statSync(path.join(wasm, file)).size).toBe(fs.statSync(path.join(source, file)).size);
        });
        const model = path.join(dist, "models", blockClass.modelURL.split("/").pop());
        expect(fs.statSync(model).size).toBeGreaterThan(1000000);
        // only the body model is shipped
        expect(fs.readdirSync(path.join(dist, "models"))).toEqual(["pose_landmarker_lite.task"]);
    });

    test("no other host is named in the sources", () => {
        const sources = [
            "src/vm/extensions/block/index.js",
            "src/vm/extensions/block/stage-coordinates.js",
            "src/vm/extensions/block/translations.json",
            "src/gui/lib/libraries/extensions/entry/index.jsx",
            "src/gui/lib/libraries/extensions/entry/translations.json",
            "scripts/bundle-assets.mjs",
            "scripts/make-sample-project.py"
        ];
        sources.forEach(file => {
            const code = fs.readFileSync(path.join(ROOT, file), "utf-8");
            expect(code).not.toMatch(/jsdelivr|googleapis|gstatic|unpkg|cdnjs/);
            (code.match(/https?:\/\/[A-Za-z0-9.-]+/g) || []).forEach(url => {
                expect(["https://asondemita.github.io", "http://www.w3.org"]).toContain(url);
            });
        });
    });

    test("the built module names no other host and sends no usage metrics", () => {
        const file = path.join(ROOT, "dist/aiBody.mjs");
        // The module is built before a release (npm version); skip on a fresh checkout without it.
        if (!fs.existsSync(file)) return;
        [file, `${file}.map`].forEach(name => {
            const code = fs.readFileSync(name, "utf-8");
            expect(code).not.toMatch(/jsdelivr|gstatic|unpkg|cdnjs/);
            // MediaPipe's metrics endpoint and the timer that posts to it are patched out
            expect(code).not.toMatch(/odml\.pa/);
            expect(code).not.toMatch(/https?:\/\/[A-Za-z0-9.-]*googleapis/);
            expect(code).not.toMatch(/setInterval\(/);
        });
        const code = fs.readFileSync(file, "utf-8");
        // The only hosts named: the one the extension is published on, and
        // a link in a comment of scratch-vm's color utility (never fetched).
        // Protobuf type names ("type.googleapis.com/...") have no scheme
        // and are not addresses.
        const hosts = new Set(code.match(/https?:\/\/[A-Za-z0-9.-]+/g) || []);
        expect([...hosts].sort()).toEqual(["https://asondemita.github.io", "https://stackoverflow.com"]);
        expect(code).toMatch(/\* https:\/\/stackoverflow\.com/);
        expect(code.split("https://stackoverflow.com").length).toBe(2);
        // the library as installed is the one the build patches
        const library = fs.readFileSync(
            path.join(ROOT, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"), "utf-8");
        expect(library.split("odml.pa.googleapis.com").length).toBe(2);
        // nothing of the hand / face / object detectors is asked for
        expect(code).not.toMatch(/gesture_recognizer\.task|face_landmarker\.task|efficientdet/);
        expect(code).toMatch(/pose_landmarker_lite\.task/);
    });

    test("the sample project uses only blocks and menu values that exist", () => {
        const file = path.join(ROOT, "projects/body-tracking.sb3");
        const project = JSON.parse(execFileSync("unzip", ["-p", file, "project.json"]).toString());
        expect(project.extensions).toEqual(["aiBody"]);
        expect(project.extensionURLs).toEqual([["aiBody", MODULE_URL]]);
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const all = Object.values(project.targets[1].blocks);
        // every block is a standard one or one of this extension
        all.forEach(item => {
            expect(item.opcode).toMatch(/^(event|control|looks|motion|aiBody)_/);
        });
        const used = all.filter(item => item.opcode.startsWith("aiBody_"));
        expect(used.map(item => item.opcode)).toEqual(expect.arrayContaining([
            "aiBody_startDetection", "aiBody_isPartFound", "aiBody_posePosition", "aiBody_menu_posePartMenu"
        ]));
        // the wrist can be out of view while the body is found: the sample asks for the wrist
        expect(used.map(item => item.opcode)).not.toContain("aiBody_isFound");
        const condition = project.targets[1].blocks[
            all.find(item => item.opcode === "control_if_else").inputs.CONDITION[1]];
        expect(condition.opcode).toBe("aiBody_isPartFound");
        expect(project.targets[1].blocks[condition.inputs.PART[1]].fields.posePartMenu[0]).toBe("16");
        // the points are shown from the start: the sample does not turn them on
        expect(used.map(item => item.opcode)).not.toContain("aiBody_setLandmarksVisible");
        used.forEach(item => {
            const opcode = item.opcode.replace("aiBody_", "");
            if (opcode.startsWith("menu_")) {
                const menu = opcode.replace("menu_", "");
                const values = block[info.menus[menu].items]().map(entry => entry.value);
                expect(item.shadow).toBe(true);
                expect(values).toContain(item.fields[menu][0]);
                // the ball follows the right wrist
                expect(item.fields[menu][0]).toBe("16");
                return;
            }
            const definition = info.blocks.find(entry => entry.opcode === opcode);
            expect(definition).toBeDefined();
            Object.keys(item.fields).forEach(name => {
                const menu = info.menus[definition.arguments[name].menu];
                expect(menu.acceptReporters).toBe(false);
                expect(block[menu.items]().map(entry => entry.value)).toContain(item.fields[name][0]);
            });
            Object.keys(item.inputs).forEach(name => {
                expect(definition.arguments[name]).toBeDefined();
            });
        });
        // every costume named in the project is in the file
        const listed = execFileSync("unzip", ["-Z1", file]).toString().split("\n");
        project.targets.forEach(target => target.costumes.forEach(costume => {
            expect(listed).toContain(costume.md5ext);
        }));
    });

    test("turning the video off clears detections", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.disableVideo = jest.fn();
        const block = new blockClass(runtime);
        block._setResult({ landmarks: [body(0.5, 0.5)] });
        block.videoToggle({ VIDEO_STATE: "off" });
        expect(runtime.ioDevices.video.disableVideo).toHaveBeenCalled();
        expect(block.isFound()).toBe(false);
    });

    test("video on mirrors, flipped does not, and a refused camera is not an error", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        await expect(block.videoToggle({ VIDEO_STATE: "on-flipped" })).resolves.toBeUndefined();
        expect(runtime.ioDevices.video.mirror).toBe(false);
        await block.videoToggle({ VIDEO_STATE: "on" });
        expect(runtime.ioDevices.video.mirror).toBe(true);
    });

    test("video transparency is clamped to 0..100", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.setPreviewGhost = jest.fn();
        const block = new blockClass(runtime);
        block.setVideoTransparency({ TRANSPARENCY: 150 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(100);
        block.setVideoTransparency({ TRANSPARENCY: -5 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(0);
    });

    test("blocks do not throw without a video device or a renderer", () => {
        const block = new blockClass({ formatMessage: msg => msg.default });
        expect(() => block.videoToggle({ VIDEO_STATE: "on" })).not.toThrow();
        expect(() => block.setVideoTransparency({ TRANSPARENCY: 50 })).not.toThrow();
        expect(() => block.setLandmarksVisible({ MODE: "show" })).not.toThrow();
        block._setResult({ landmarks: [body(0.5, 0.5)] });
        expect(() => block._drawOverlay()).not.toThrow();
        expect(() => block.stopDetection()).not.toThrow();
    });
});
