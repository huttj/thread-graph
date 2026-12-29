# Brief for training texts in the style of real replies

First read `LABELS.md` (the kinds). Do not open any other file of the project, above all not `data/test.tsv` and nothing in `.codinger/`.

Write 800 invented replies as `kind<TAB>text`, one per line, no header, by hand (no templates, no scripts that combine phrases, no web):
object 280, agree 150, question 110, other 110, joke 70, experience 35, idea 25, link 20.

Imagine about 40 different popular posts in your topic, and for each write the pile of replies that strangers leave. Real replies are ruder, shorter and more sarcastic than what you would write by habit:
- Most have 1 to 12 words. Some are one word. A few are long rants. Lower case, typos, missing punctuation, slang, ALL CAPS now and then.
- `object`: one-line insults to the post, its author or a thing (no slurs, no threats); verdicts ("garbage", "mid"); complaints about what is missing, often as a short question or a "no ..." fragment; sarcastic praise that is an attack; "imagine ..."; accusations of ads, bots, AI, clickbait; corrections; people who quit or cancel.
- `agree`: fragments about a detail they like, thanks, praise that names what it solves, "finally", hype, defence of the author, short endorsement of one item.
- `question`: often after praise or a remark, without a question mark, or with a "?" in the middle; about details, limits, price, reasons.
- `other`: names of things alone, neutral remarks, tags of people, bot commands, half sentences whose meaning needs the post, observations that are neither positive nor negative.
- `joke`: dry, deadpan, absurd; most without "lol" or an emoji.
Each text must have its own construction: do not start many with the same words. About 8% in other languages. No names or handles of real private persons, and no politicians. Titles of films, products and companies are fine.

At the end check the counts and that every line has one tab. Reply only with the counts.
