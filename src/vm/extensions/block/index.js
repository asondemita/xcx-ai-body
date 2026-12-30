import {FilesetResolver, PoseLandmarker} from '@mediapipe/tasks-vision';
import BlockType from '../../extension-support/block-type';
import ArgumentType from '../../extension-support/argument-type';
import Cast from '../../util/cast';
import {STAGE_WIDTH, STAGE_HEIGHT, toStageX, toStageY} from './stage-coordinates';
import translations from './translations.json';
import blockIcon from './block-icon.svg';
import menuIcon from './menu-icon.svg';

/**
 * Formatter which is used for translation.
 * This will be replaced which is used in the runtime.
 * @param {object} messageData - format-message object
 * @returns {string} - message for the locale
 */
let formatMessage = messageData => messageData.default;

/**
 * Setup format-message for this extension.
 */
const setupTranslations = () => {
    if (typeof formatMessage.setup !== 'function') return;
    const localeSetup = formatMessage.setup();
    if (localeSetup && localeSetup.translations[localeSetup.locale]) {
        Object.assign(
            localeSetup.translations[localeSetup.locale],
            translations[localeSetup.locale]
        );
    }
};

const EXTENSION_ID = 'aiBody';

/**
 * URL to get this extension as a module.
 * When it was loaded as a module, 'extensionURL' will be replaced a URL which is retrieved from.
 * @type {string}
 */
let extensionURL = 'https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs';

/**
 * The `dist/` folder this extension is published in. The WASM runtime and
 * the model are read from it when the module was loaded from somewhere
 * that has no `dist/` folder (a local file, for example).
 * @type {string}
 */
const DEFAULT_ASSET_BASE_URL = 'https://asondemita.github.io/xcx-ai-body/dist/';

/**
 * Version of @mediapipe/tasks-vision whose WASM runtime is fetched. It must
 * be the version bundled into this module (see package.json); a unit test
 * checks that the two agree.
 * @type {string}
 */
const TASKS_VISION_VERSION = '1.3.0';

/**
 * File name of the body model in the `models/` folder.
 * @type {string}
 */
const MODEL_FILE = 'pose_landmarker_lite.task';

/**
 * The folder holding the WASM runtime and the model: the `dist/` folder the
 * module was loaded from, so that no other host is needed (school filters
 * often block CDNs). It is the same for `dist/aiBody.mjs` and for a
 * versioned `dist/1.2.3/aiBody.mjs`.
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - URL of the `dist/` folder, ending with a slash.
 */
const assetBaseURL = moduleURL => {
    const url = String(moduleURL || '');
    const at = url.lastIndexOf('/dist/');
    if (!/^https?:\/\//.test(url) || at < 0) return DEFAULT_ASSET_BASE_URL;
    return url.slice(0, at + '/dist/'.length);
};

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - folder of the WASM runtime (too large to bundle into
 *   the module). The folder name carries the version, so modules of older
 *   versions keep finding the runtime they were built for.
 */
const wasmBaseURL = moduleURL =>
    `${assetBaseURL(moduleURL)}tasks-vision-${TASKS_VISION_VERSION}/wasm`;

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - URL of the body model.
 */
const modelURL = moduleURL => `${assetBaseURL(moduleURL)}models/${MODEL_FILE}`;

/**
 * Maximum number of people detected at once. The blocks always report the
 * first one (the leftmost on the stage).
 * @type {number}
 */
const MAX_POSES = 2;

/**
 * Video states, the same values as the video sensing extension.
 */
const VideoState = {
    OFF: 'off',
    ON: 'on',
    ON_FLIPPED: 'on-flipped'
};

/**
 * Menu items for landmark indices. "Left" / "right" are always the person's
 * own left / right, as in MediaPipe.
 */
const POSE_PARTS = [
    {value: 0, id: 'aiBody.posePart.nose', default: '鼻'},
    {value: 5, id: 'aiBody.posePart.rightEye', default: '右目'},
    {value: 2, id: 'aiBody.posePart.leftEye', default: '左目'},
    {value: 8, id: 'aiBody.posePart.rightEar', default: '右耳'},
    {value: 7, id: 'aiBody.posePart.leftEar', default: '左耳'},
    {value: 12, id: 'aiBody.posePart.rightShoulder', default: '右肩'},
    {value: 11, id: 'aiBody.posePart.leftShoulder', default: '左肩'},
    {value: 14, id: 'aiBody.posePart.rightElbow', default: '右ひじ'},
    {value: 13, id: 'aiBody.posePart.leftElbow', default: '左ひじ'},
    {value: 16, id: 'aiBody.posePart.rightWrist', default: '右手首'},
    {value: 15, id: 'aiBody.posePart.leftWrist', default: '左手首'},
    {value: 24, id: 'aiBody.posePart.rightHip', default: '右腰'},
    {value: 23, id: 'aiBody.posePart.leftHip', default: '左腰'},
    {value: 26, id: 'aiBody.posePart.rightKnee', default: '右ひざ'},
    {value: 25, id: 'aiBody.posePart.leftKnee', default: '左ひざ'},
    {value: 28, id: 'aiBody.posePart.rightAnkle', default: '右足首'},
    {value: 27, id: 'aiBody.posePart.leftAnkle', default: '左足首'}
];

/**
 * Landmark (the nose) used to order people from the left of the stage to the
 * right, so that the first one does not change when MediaPipe reorders its
 * output.
 * @type {number}
 */
const ORDER_LANDMARK = 0;

/**
 * Color of the landmark overlay.
 * @type {string}
 */
const OVERLAY_COLOR = '#ff6d00';

/**
 * The overlay canvas is drawn at twice the stage size to stay sharp.
 * @type {number}
 */
const OVERLAY_SCALE = 2;

const round1 = value => Math.round(value * 10) / 10;

/**
 * Body points the pose model is less sure to see than this are treated as
 * not found: the model also guesses where hidden points (the knees of
 * someone sitting at a desk, for example) would be.
 * @type {number}
 */
const POSE_VISIBILITY_THRESHOLD = 0.5;

/**
 * @param {object} landmark - a landmark of a detection.
 * @returns {boolean} - whether it is a body point that is out of view.
 */
const isHidden = landmark => landmark.hidden === true;

/**
 * Scratch 3.0 blocks which detect body poses in the camera video with
 * MediaPipe.
 */
class ExtensionBlocks {
    /**
     * A translation object which is used in this class.
     * @param {FormatObject} formatter - translation object
     */
    static set formatMessage (formatter) {
        formatMessage = formatter;
        if (formatMessage) setupTranslations();
    }

    /**
     * @return {string} - the name of this extension.
     */
    static get EXTENSION_NAME () {
        return formatMessage({
            id: 'aiBody.name',
            default: 'AIカメラ（体）',
            description: 'name of the extension'
        });
    }

    /**
     * @return {string} - the ID of this extension.
     */
    static get EXTENSION_ID () {
        return EXTENSION_ID;
    }

    /**
     * @return {string} - version of the MediaPipe WASM runtime this extension loads.
     */
    static get TASKS_VISION_VERSION () {
        return TASKS_VISION_VERSION;
    }

    /**
     * @return {string} - folder the WASM runtime is read from.
     */
    static get wasmBaseURL () {
        return wasmBaseURL(extensionURL);
    }

    /**
     * @return {string} - URL the body model is read from.
     */
    static get modelURL () {
        return modelURL(extensionURL);
    }

    /**
     * URL to get this extension.
     * @type {string}
     */
    static get extensionURL () {
        return extensionURL;
    }

    /**
     * Set URL to get this extension.
     * The extensionURL will be changed to the URL of the loading server.
     * @param {string} url - URL
     */
    static set extensionURL (url) {
        extensionURL = url;
    }

    /**
     * Construct a set of blocks for the AI Camera Body extension.
     * @param {Runtime} runtime - the Scratch 3.0 runtime.
     */
    constructor (runtime) {
        /**
         * The Scratch 3.0 runtime.
         * @type {Runtime}
         */
        this.runtime = runtime;

        if (runtime.formatMessage) {
            // Replace 'formatMessage' to a formatter which is used in the runtime.
            formatMessage = runtime.formatMessage;
        }

        // Whether the detector is running.
        this._enabled = false;

        // Latest detected people, ordered left to right on the stage.
        // Each item: {landmarks: [{x, y, hidden?}] (normalized)}.
        this._detections = [];

        // The loaded MediaPipe task and its in-flight load promise.
        this._task = null;
        this._taskPromise = null;
        this._filesetPromise = null;

        // Detection loop state.
        this._loopScheduled = false;
        this._lastVideoTime = -1;
        this._lastTimestamp = 0;

        // Landmark overlay (created lazily on first use). The detected
        // points are shown from the start; a block can hide them.
        this._landmarksVisible = true;
        this._overlayCanvas = null;
        this._overlayCtx = null;
        this._overlaySkinId = null;
        this._overlayDrawableId = null;

        // The red stop button stops the detection like the stop block does.
        // The video stays on and the loaded model is kept, so the start
        // block resumes at once (the green flag also stops everything first).
        if (typeof runtime.on === 'function') {
            runtime.on('PROJECT_STOP_ALL', () => this.stopDetection());
        }
    }

    /**
     * @returns {object} metadata for this extension and its blocks.
     */
    getInfo () {
        setupTranslations();
        return {
            id: ExtensionBlocks.EXTENSION_ID,
            name: ExtensionBlocks.EXTENSION_NAME,
            extensionURL: ExtensionBlocks.extensionURL,
            blockIconURI: blockIcon,
            menuIconURI: menuIcon,
            showStatusButton: false,
            blocks: [
                {
                    opcode: 'videoToggle',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiBody.videoToggle',
                        default: 'ビデオを [VIDEO_STATE] にする',
                        description: 'turn the camera video on or off'
                    }),
                    arguments: {
                        VIDEO_STATE: {
                            type: ArgumentType.STRING,
                            menu: 'videoStateMenu',
                            defaultValue: VideoState.ON
                        }
                    }
                },
                {
                    opcode: 'setVideoTransparency',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiBody.setVideoTransparency',
                        default: 'ビデオの透明度を [TRANSPARENCY] にする',
                        description: 'set the transparency of the video preview'
                    }),
                    arguments: {
                        TRANSPARENCY: {type: ArgumentType.NUMBER, defaultValue: 50}
                    }
                },
                '---',
                {
                    opcode: 'startDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiBody.startDetection',
                        default: '体をみつけはじめる',
                        description: 'start detecting bodies'
                    })
                },
                {
                    opcode: 'stopDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiBody.stopDetection',
                        default: '体をみつけるのをやめる',
                        description: 'stop detecting bodies'
                    })
                },
                {
                    opcode: 'setLandmarksVisible',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiBody.setLandmarksVisible',
                        default: 'みつけた点を [MODE]',
                        description: 'show or hide the detected landmarks on the stage'
                    }),
                    arguments: {
                        // The points are shown from the start, so the block
                        // is first of all the way to hide them.
                        MODE: {type: ArgumentType.STRING, menu: 'showHideMenu', defaultValue: 'hide'}
                    }
                },
                {
                    opcode: 'isFound',
                    blockType: BlockType.BOOLEAN,
                    text: formatMessage({
                        id: 'aiBody.isFound',
                        default: '体がみつかった',
                        description: 'whether a body is in view'
                    })
                },
                {
                    opcode: 'isPartFound',
                    blockType: BlockType.BOOLEAN,
                    text: formatMessage({
                        id: 'aiBody.isPartFound',
                        default: '体の [PART] がみつかった',
                        description: 'whether a body landmark is in view'
                    }),
                    arguments: {
                        PART: {type: ArgumentType.STRING, menu: 'posePartMenu', defaultValue: '0'}
                    }
                },
                '---',
                {
                    opcode: 'posePosition',
                    blockType: BlockType.REPORTER,
                    text: formatMessage({
                        id: 'aiBody.posePosition',
                        default: '体の [PART] の [AXIS]',
                        description: 'stage position of a body landmark'
                    }),
                    arguments: {
                        PART: {type: ArgumentType.STRING, menu: 'posePartMenu', defaultValue: '0'},
                        AXIS: {type: ArgumentType.STRING, menu: 'axisMenu', defaultValue: 'x'}
                    }
                }
            ],
            menus: {
                videoStateMenu: {acceptReporters: false, items: 'getVideoStateMenu'},
                showHideMenu: {acceptReporters: false, items: 'getShowHideMenu'},
                axisMenu: {acceptReporters: false, items: 'getAxisMenu'},
                // The part menu accepts reporters so any landmark number can be used.
                posePartMenu: {acceptReporters: true, items: 'getPosePartMenu'}
            }
        };
    }

    // ---- Menus ----

    /**
     * Build menu items from a list of {value, id, default}.
     * @param {Array} list - menu definitions.
     * @returns {Array} - items for a block menu.
     */
    _menuItems (list) {
        return list.map(item => ({
            text: formatMessage({id: item.id, default: item.default, description: 'menu item'}),
            value: String(item.value)
        }));
    }

    getVideoStateMenu () {
        return this._menuItems([
            {value: VideoState.ON, id: 'aiBody.videoState.on', default: '入'},
            {value: VideoState.OFF, id: 'aiBody.videoState.off', default: '切'},
            {value: VideoState.ON_FLIPPED, id: 'aiBody.videoState.onFlipped', default: '左右反転'}
        ]);
    }

    getShowHideMenu () {
        return this._menuItems([
            {value: 'hide', id: 'aiBody.landmarks.hide', default: '隠す'},
            {value: 'show', id: 'aiBody.landmarks.show', default: '表示する'}
        ]);
    }

    getAxisMenu () {
        return this._menuItems([
            {value: 'x', id: 'aiBody.axis.x', default: 'x座標'},
            {value: 'y', id: 'aiBody.axis.y', default: 'y座標'}
        ]);
    }

    getPosePartMenu () {
        return this._menuItems(POSE_PARTS);
    }

    // ---- Video ----

    /**
     * @returns {?object} - the runtime's video IO device.
     */
    _videoDevice () {
        const devices = this.runtime && this.runtime.ioDevices;
        return (devices && devices.video) || null;
    }

    /**
     * @returns {?HTMLVideoElement} - the camera video element, when it is on.
     */
    _videoElement () {
        const device = this._videoDevice();
        return (device && device.provider && device.provider.video) || null;
    }

    /**
     * @returns {boolean} - whether the stage shows the video mirrored.
     */
    _isMirrored () {
        const device = this._videoDevice();
        return !device || device.mirror !== false;
    }

    /**
     * Turn the camera on (mirrored unless `flipped`).
     * @param {boolean} [flipped] - show the image as the camera sees it.
     * @returns {Promise} - resolves when the video is ready or was refused.
     */
    _enableVideo (flipped = false) {
        const device = this._videoDevice();
        if (!device) return Promise.resolve();
        device.mirror = !flipped;
        const request = device.enableVideo();
        if (!request || typeof request.then !== 'function') return Promise.resolve();
        // A refused camera permission must not break the script.
        return request.catch(() => {});
    }

    videoToggle (args) {
        const state = Cast.toString(args.VIDEO_STATE);
        const device = this._videoDevice();
        if (!device) return;
        if (state === VideoState.OFF) {
            device.disableVideo();
            this._clearDetections();
            return;
        }
        return this._enableVideo(state === VideoState.ON_FLIPPED);
    }

    setVideoTransparency (args) {
        const device = this._videoDevice();
        if (!device) return;
        const transparency = Math.max(0, Math.min(100, Cast.toNumber(args.TRANSPARENCY)));
        device.setPreviewGhost(transparency);
    }

    // ---- Detection ----

    /**
     * @returns {Promise} - resolves to the WASM fileset of the task.
     */
    _loadFileset () {
        if (!this._filesetPromise) {
            this._filesetPromise = FilesetResolver.forVisionTasks(wasmBaseURL(extensionURL))
                .catch(error => {
                    this._filesetPromise = null;
                    throw error;
                });
        }
        return this._filesetPromise;
    }

    /**
     * Create the MediaPipe pose landmarker.
     * @param {object} fileset - the WASM fileset.
     * @param {string} delegate - 'GPU' or 'CPU'.
     * @returns {Promise} - resolves to the task.
     */
    _createTask (fileset, delegate) {
        return PoseLandmarker.createFromOptions(fileset, {
            baseOptions: {
                modelAssetPath: modelURL(extensionURL),
                delegate
            },
            runningMode: 'VIDEO',
            numPoses: MAX_POSES
        });
    }

    /**
     * Load the MediaPipe task, on the GPU when possible.
     * @returns {Promise} - resolves to the task, or null when loading failed.
     */
    _loadTask () {
        if (this._task) return Promise.resolve(this._task);
        if (!this._taskPromise) {
            this._taskPromise = this._loadFileset()
                .then(fileset => this._createTask(fileset, 'GPU')
                    .catch(() => this._createTask(fileset, 'CPU')))
                .then(task => {
                    this._task = task;
                    return task;
                })
                .catch(error => {
                    // Forget the failure so the block can be tried again.
                    this._taskPromise = null;
                    // eslint-disable-next-line no-console
                    console.error('AI Camera Body: failed to load the detector', error);
                    return null;
                });
        }
        return this._taskPromise;
    }

    /**
     * Start the detector. The block waits until the model is loaded, so the
     * blocks after it can use the results right away.
     * @returns {Promise} - resolves when the detector is ready.
     */
    startDetection () {
        this._enabled = true;
        // Detection needs the camera, so turn it on when it is off.
        const video = this._videoElement() ? Promise.resolve() : this._enableVideo(!this._isMirrored());
        return Promise.all([video, this._loadTask()]).then(() => {
            this._scheduleLoop();
        });
    }

    stopDetection () {
        this._enabled = false;
        this._clearDetections();
    }

    _clearDetections () {
        this._detections = [];
        this._drawOverlay();
    }

    /**
     * Run the detection loop on the next animation frame while the detector
     * is enabled.
     */
    _scheduleLoop () {
        if (this._loopScheduled) return;
        if (!this._enabled) return;
        if (typeof requestAnimationFrame !== 'function') return;
        this._loopScheduled = true;
        requestAnimationFrame(() => {
            this._loopScheduled = false;
            this._detectFrame();
            this._scheduleLoop();
        });
    }

    /**
     * Run the detector on the current video frame.
     */
    _detectFrame () {
        const video = this._videoElement();
        if (!video || video.readyState < 2 || !video.videoWidth) {
            // The camera was turned off: do not keep reporting stale results.
            if (!video && this._detections.length > 0) this._clearDetections();
            return;
        }
        // Skip when the camera has not produced a new frame yet.
        if (video.currentTime === this._lastVideoTime) return;
        this._lastVideoTime = video.currentTime;
        if (!this._enabled || !this._task) return;
        // MediaPipe requires strictly increasing timestamps.
        const timestamp = Math.max(performance.now(), this._lastTimestamp + 1);
        this._lastTimestamp = timestamp;
        try {
            this._setResult(this._task.detectForVideo(video, timestamp));
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('AI Camera Body: detection failed', error);
        }
        this._drawOverlay();
    }

    /**
     * Store a MediaPipe result as a list of people ordered from the left of
     * the stage to the right. Points the model is not sure to see are marked
     * as hidden.
     * @param {object} result - result object of the pose landmarker.
     */
    _setResult (result) {
        const lists = (result && result.landmarks) || [];
        const detections = lists.map(landmarks => ({
            landmarks: landmarks.map(landmark => (
                typeof landmark.visibility === 'number' &&
                landmark.visibility < POSE_VISIBILITY_THRESHOLD ?
                    Object.assign({}, landmark, {hidden: true}) : landmark
            ))
        }));
        const mirror = this._isMirrored();
        const orderX = detection => {
            const landmark = detection.landmarks[ORDER_LANDMARK];
            return landmark ? toStageX(landmark.x, mirror) : 0;
        };
        detections.sort((a, b) => orderX(a) - orderX(b));
        this._detections = detections;
    }

    /**
     * @returns {?object} - the first (leftmost on the stage) detected person,
     *   or null when there is none.
     */
    _detection () {
        return this._detections[0] || null;
    }

    /**
     * @returns {boolean} - whether a body is detected now.
     */
    isFound () {
        return this._detections.length > 0;
    }

    /**
     * A landmark that is in view.
     * @param {?object} detection - a detection or null.
     * @param {*} part - landmark index from a block argument.
     * @returns {?object} - the landmark, or null when it is not detected
     *   (nobody is found, there is no such landmark, or it is out of view).
     */
    _landmark (detection, part) {
        if (!detection) return null;
        const landmark = detection.landmarks[Math.floor(Cast.toNumber(part))];
        if (!landmark || isHidden(landmark)) return null;
        return landmark;
    }

    /**
     * Stage coordinate of a landmark.
     * @param {?object} detection - a detection or null.
     * @param {*} part - landmark index from a block argument.
     * @param {*} axis - 'x' or 'y'.
     * @returns {number|string} - the coordinate, or '' when it is not detected.
     */
    _coordinate (detection, part, axis) {
        const landmark = this._landmark(detection, part);
        if (!landmark) return '';
        if (Cast.toString(axis) === 'y') return round1(toStageY(landmark.y));
        return round1(toStageX(landmark.x, this._isMirrored()));
    }

    /**
     * @param {object} args - block arguments.
     * @returns {boolean} - whether the position block reports a value for
     *   this body point now.
     */
    isPartFound (args) {
        return this._landmark(this._detection(), args.PART) !== null;
    }

    posePosition (args) {
        return this._coordinate(this._detection(), args.PART, args.AXIS);
    }

    // ---- Landmark overlay ----

    setLandmarksVisible (args) {
        this._landmarksVisible = Cast.toString(args.MODE) !== 'hide';
        this._drawOverlay();
    }

    /**
     * Create the renderer skin and drawable for the overlay if needed.
     * @returns {boolean} - whether the overlay is available.
     */
    _ensureOverlay () {
        if (this._overlaySkinId !== null) return true;
        const renderer = this.runtime && this.runtime.renderer;
        if (!renderer || typeof document === 'undefined') return false;
        const canvas = document.createElement('canvas');
        canvas.width = STAGE_WIDTH * OVERLAY_SCALE;
        canvas.height = STAGE_HEIGHT * OVERLAY_SCALE;
        this._overlayCanvas = canvas;
        this._overlayCtx = canvas.getContext('2d');
        this._overlaySkinId = renderer.createBitmapSkin(canvas, OVERLAY_SCALE);
        // The 'pen' layer group is above the video and behind every sprite.
        this._overlayDrawableId = renderer.createDrawable('pen');
        renderer.updateDrawableSkinId(this._overlayDrawableId, this._overlaySkinId);
        return true;
    }

    /**
     * Redraw the overlay from the latest detections (or clear it when hidden).
     */
    _drawOverlay () {
        // Nothing to draw or to clear before the overlay is needed.
        if (this._overlaySkinId === null &&
            (!this._landmarksVisible || this._detections.length === 0)) return;
        if (!this._ensureOverlay()) return;
        const ctx = this._overlayCtx;
        const mirror = this._isMirrored();
        ctx.clearRect(0, 0, this._overlayCanvas.width, this._overlayCanvas.height);
        if (this._landmarksVisible) {
            const point = landmark => ({
                x: (toStageX(landmark.x, mirror) + (STAGE_WIDTH / 2)) * OVERLAY_SCALE,
                y: ((STAGE_HEIGHT / 2) - toStageY(landmark.y)) * OVERLAY_SCALE
            });
            this._detections.forEach(pose => {
                this._drawLines(ctx, pose.landmarks, PoseLandmarker.POSE_CONNECTIONS,
                    OVERLAY_COLOR, 4, point);
                this._drawDots(ctx, pose.landmarks, OVERLAY_COLOR, 5, point);
            });
        }
        this.runtime.renderer.updateBitmapSkin(this._overlaySkinId, this._overlayCanvas, OVERLAY_SCALE);
        this.runtime.requestRedraw();
    }

    _drawLines (ctx, landmarks, connections, color, width, point) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        (connections || []).forEach(connection => {
            const start = landmarks[connection.start];
            const end = landmarks[connection.end];
            if (!start || !end || isHidden(start) || isHidden(end)) return;
            const from = point(start);
            const to = point(end);
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
        });
        ctx.stroke();
    }

    _drawDots (ctx, landmarks, color, radius, point) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        landmarks.forEach(landmark => {
            if (isHidden(landmark)) return;
            const p = point(landmark);
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });
    }
}

export {ExtensionBlocks as default, ExtensionBlocks as blockClass};
