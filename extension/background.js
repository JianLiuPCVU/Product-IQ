import {installAnalytics} from './analytics-worker.js';
installAnalytics(chrome);
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(console.error);
