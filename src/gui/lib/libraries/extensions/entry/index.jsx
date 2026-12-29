/**
 * This is an extension for Xcratch.
 */

import iconURL from './entry-icon.svg';
import insetIconURL from './inset-icon.svg';
import translations from './translations.json';
import {version as packageVersion} from '../../../../../../package.json';

/**
 * Formatter to translate the messages in this extension.
 * This will be replaced which is used in the React component.
 * @param {object} messageData - data for format-message
 * @returns {string} - translated message for the current locale
 */
let formatMessage = messageData => messageData.defaultMessage;

const version = `v${packageVersion}`;

const entry = {
    get name () {
        return formatMessage({
            id: 'aiBody.entry.name',
            defaultMessage: 'AIカメラ（体）',
            description: 'name of the extension'
        });
    },
    extensionId: 'aiBody',
    extensionURL: 'https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs',
    collaborator: 'asondemita',
    iconURL: iconURL,
    insetIconURL: insetIconURL,
    get description () {
        return `${formatMessage({
            defaultMessage: 'カメラで体の動き（肩・ひじ・手首・ひざなど）を見つけます。MediaPipe を使っています。',
            description: 'Description for this extension',
            id: 'aiBody.entry.description'
        })} (${version})`;
    },
    tags: ['camera', 'ai', 'body'],
    featured: true,
    disabled: false,
    bluetoothRequired: false,
    internetConnectionRequired: true,
    helpLink: 'https://asondemita.github.io/xcx-ai-body/',
    setFormatMessage: formatter => {
        formatMessage = formatter;
    },
    translationMap: translations
};

export {entry}; // loadable-extension needs this line.
export default entry;
