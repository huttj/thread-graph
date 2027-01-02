# Thread Graph

A bookmarklet that shows a thread on X as a graph. You can pan, zoom, search and reply to any post in it.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/example-dark.png"><img src="docs/example.png" alt="A thread as a graph: each post is a card, and lines connect the replies"></picture>

**[Install it here](https://isles.prolifica.app/7yosbmb474)**, or copy the text of [`dist/bookmarklet.txt`](dist/bookmarklet.txt) into the address of a new bookmark. For Firefox, use [`dist/bookmarklet-firefox.txt`](dist/bookmarklet-firefox.txt). Then open a post on x.com and click the bookmark.

### As an extension

In Chromium browsers where the bookmark does not work, such as Dia, use the extension. It runs the same code, only after you click its icon, and it has access only to the tab where you click.

1. [Download the extension](https://threadgraph.app/thread-graph-extension.zip) and unpack it. Keep the folder: the browser reads the extension from it.
2. Open `chrome://extensions` and turn on Developer mode.
3. Press "Load unpacked" and choose the folder `thread-graph-extension`, or `dist/extension` in this repository.
4. Open a post on x.com and click the icon of Thread Graph.

To update, replace the folder with the new one, and press the reload button of the extension. Thanks to [forthrighter](https://github.com/forthrighter) for the idea and the first version.

## What it does

- It loads the replies of the thread, and pauses after about 150 posts until you press Continue. The thread that you opened comes first, from the top down. A right click on a post can load the thread below it first, look for new replies in it, or copy the post.
- It marks what each post does (asks, informs, argues, objects, urges, tells, plays, praises, criticizes, connects, reflects) and how it sounds (warm, amused, critical, angry and others). A small neural net in the bookmarklet does this. No text leaves your browser for it.
- It paints the feelings of each post on its card, as watercolor, splotches or a gradient. On a longer post, the color stands near the words that cause it. A click on the icon of a post shows a radar graph, and you can correct the label.
- A double click on a post zooms to it, and a double click on its first row closes the branch below it.
- Drafts draw their Markdown while you type. X gets its own bold and italic with Premium, and letters that look the same without it.
- It shows link previews, and the translations that X has made.
- You can highlight a passage and comment on it. Reply and Quote start with your passages, and the draft and the comments stay in sync.
- Filters hide or fade posts: by a range of likes or of time, by kind, by feeling, or only the replies that became conversations. When you open a thread again, it marks the replies that are new.
- It shows the posts of one person, of the people you follow, or of mutuals, and copies a thread as plain text.

Everything runs in the page. There is no server, and saved threads, drafts and comments stay in your browser. X's own page sends your replies.

## Before you use it

The graph asks X for posts with the same requests as X's own page. [X's rules on automation](https://help.x.com/en/rules-and-policies/x-automation) say that scripting its website can lead to permanent suspension of an account. Use it at your own risk. A change by X can also break it.

The net is often wrong. On threads that it had not seen, about 7 of 10 of the icons and feelings that it was sure of were right, and about half of its pale icons ("Maybe ..."), judged against labels made by a language model.

## Build and test

```sh
npm install
node build.mjs                      # writes dist/
node test/run.mjs                   # an invented thread in headless Chrome
node test/run.mjs --logged-in       # the same, with the pages that a signed-in user sees
node test/bar.mjs
N=1 node test/quotes.mjs
N=1 node test/new.mjs
node test/filters.mjs
node test/history.mjs
node test/quoted.mjs
node test/news.mjs
node test/view.mjs
node test/subthread.mjs
node test/theme.mjs
N=70 node test/fold.mjs
N=45 node test/ink.mjs
N=60 node test/time.mjs
N=1 node test/fonts.mjs
N=1 node test/links.mjs
node test/extension.mjs             # clicks the icon of the extension
node test/firefox.mjs               # needs Firefox
```

- `src/graph.js`: all the code of the graph
- `extension/`: the manifest, the icons and the click handler of the extension. `build.mjs` adds the graph and writes `dist/extension/`.
- `build.json`: the number of the build, which the graph shows in its corner. `build.mjs` raises it when the code changes.
- `classifier/kinds-net.js`: the net, in the version for Chrome. Firefox allows only 65,536 characters for a bookmark, so there the same net comes from an image in a post on X (`site/net/net.png`; https://threadgraph.app/net/ opens it). `kinds-net-fox.js` reads it: the image holds only numbers and words, and the graph accepts only the image with the right checksum. Without the image, a much smaller net names only what it is very sure of.
- `classifier/net/`: the scripts that train them. The real replies that they also use are not in this repository, so the scripts do not run as they are.

## How the net learned

A large model ([twitter-roberta-base-sentiment-latest](https://huggingface.co/cardiffnlp/twitter-roberta-base-sentiment-latest)) learned from labelled texts, and the net learned from its answers. The texts: invented posts (`classifier/data/`), [GoEmotions](https://github.com/google-research/google-research/tree/master/goemotions), [TweetEval](https://github.com/cardiffnlp/tweeteval), Sentiment140, and about 1,200 real replies. The net holds weights for words and pairs of words, not the texts.

## License

MIT
