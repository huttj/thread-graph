// A click on the icon runs the graph in the page, as the bookmark does. Nothing runs before the click.
const ON_X = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//;
const note = (tabId, badge, title) => Promise.all([chrome.action.setBadgeText({ tabId, text: badge }), chrome.action.setTitle({ tabId, title })]);

chrome.action.onClicked.addListener(async ({ id, url = '' }) => {
  if (!ON_X.test(url)) return note(id, '!', 'Thread Graph: open a post on x.com first');
  try {
    // MAIN: the graph uses the page's own fetch and history, so it must run in the page's world. The security policy of the page does not block it there.
    await chrome.scripting.executeScript({ target: { tabId: id }, world: 'MAIN', files: ['graph.js'] });
    await note(id, '', 'Thread Graph');
  } catch (e) {
    console.error(e);
    await note(id, '!', `Thread Graph could not start: ${e.message}`);
  }
});
