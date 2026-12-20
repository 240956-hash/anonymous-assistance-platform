# Law texts for the AI lawyer

Texts are collected in AAP-57 and loaded into Supabase by
`scripts/ingest_laws.py` (AAP-45). They are taken from the PDF files of the
Эталонный контрольный банк НПА РК (ЭКБ НПА РК), the official reference bank
of legal acts, in Russian. The `url` header points to the same document on
adilet.zan.kz.

## File format

One `.txt` file per law (UTF-8). The first three lines are the header; the
text of the law follows, in Russian:

```
# law: Кодекс Республики Казахстан об административных правонарушениях
# url: https://adilet.zan.kz/rus/docs/K1400000235
# edition: 2024-06-15
Статья 73. Противоправные действия в сфере семейно-бытовых отношений
1. ...
```

- `law`: the law's name, written the same way in every file and in
  `control_questions.json`.
- `url`: the law's page on adilet.zan.kz (other sites are rejected).
- `edition`: the date of the edition the text was taken from, as shown in the
  ЭКБ PDF («Дата редакции»), YYYY-MM-DD.
- Every article starts on its own line with `Статья N.` (`N` may be `109-1`),
  then one paragraph per line. Chapter headings may stay; they are not stored.
  Footnotes («Сноска. ...») are removed.
- Only the articles listed below go in the file.

## How the texts were extracted

`scripts/extract_ezan.py` builds the files from the Russian PDFs of ЭКБ НПА РК.
The PDFs are not kept in the repository.

1. Download each document from ЭКБ НПА РК as PDF into one folder, named by its
   code on adilet.zan.kz: `Z2500000245.pdf`, `K1400000226.pdf`,
   `K1400000235.pdf`, `K1100000518.pdf`.
2. Install poppler for `pdftotext` (`brew install poppler` or
   `apt install poppler-utils`).
3. From `ai-service/`: `python -m scripts.extract_ezan path/to/pdfs`

The script takes the edition date from the page header of the PDF, removes
that header and the footnotes, and joins the lines of each paragraph. A hyphen
at the end of a line is kept: it is part of the word, as in
«психолого-педагогических». It keeps only the articles listed in its `LAWS`
table and checks every paragraph against a second extraction
(`pdftotext -raw`), so the wording of the articles is not changed. To add an
article, add its number to `LAWS` and run the script again.

## What is collected

| File | Law | Code on adilet | Edition | Articles |
|---|---|---|---|---|
| `law_on_offence_prevention.txt` | Закон РК от 30.12.2025 № 245-VIII «О профилактике правонарушений» | Z2500000245 | 2026-09-01 | 1, 10, 11, 37, 48, 51, 52, 60, 61, 69, 71, 72 |
| `criminal_code.txt` | Уголовный кодекс РК | K1400000226 | 2026-08-20 | 106, 107, 108-1, 109-1, 110, 115, 115-1, 120, 121, 125, 125-1, 126 |
| `administrative_offences_code.txt` | Кодекс РК об административных правонарушениях | K1400000235 | 2026-08-20 | 54, 73, 461, 669 |
| `marriage_and_family_code.txt` | Кодекс РК «О браке (супружестве) и семье» | K1100000518 | 2026-08-25 | 16–24, 75–82, 138–144, 147–150, 163, 164, 169, 171 |

What changed against the first draft of this list:

- Закон РК «О профилактике бытового насилия» (№ 214-IV) lost force on
  2 March 2026. It was replaced by Закон РК «О профилактике правонарушений»
  (№ 245-VIII), and only its articles on domestic violence and help to
  victims are kept: basic terms (1), family support centres and mobile groups
  (10, 11), organisations that help victims (37), individual prevention
  measures, an official warning and a ban on approaching the victim (48, 51,
  52), the protective order (60), special requirements to the offender's
  behaviour (61), psychological help (69), victimological prevention (71) and
  domestic violence (72).
- Уголовный кодекс РК: articles 108 and 109 were excluded in 2017. Light harm
  to health and beatings are articles 108-1 and 109-1, added in 2024. There is
  no separate article on systematic beatings: repeated beatings are point 7)
  of part 2 of article 109-1 («неоднократно»). Stalking (115-1) and forced
  marriage (125-1) were added in 2025.
- Кодекс РК об административных правонарушениях: articles 73-1 and 73-2 were
  excluded in 2024; light harm to health and beatings are now offences under
  УК 108-1 and 109-1. Breaking a protective order is article 461, breaking the
  special requirements set by a court is part 2 of article 669, and article 54
  sets out what those requirements are.
- Кодекс РК «О браке (супружестве) и семье»: dissolution of marriage (16–24),
  deprivation and restriction of parental rights (75–81), taking a child away
  when the child's life or health is under direct threat (82), alimony for
  children (138–144) and for spouses and former spouses (147–150), and
  collecting alimony through a court (163, 164, 169, 171).

## Control questions (AAP-45, AAP-79)

`control_questions.json` holds 13 questions written the way a user of the app
would ask, each with the articles that should answer it:

```
{"question": "...", "expected": [{"law_name": "...", "article": "109-1"}]}
```

A case passes when one of the expected articles is in the first 5 results.
Some questions list two articles because either one answers them; for
example, beatings over years fall under 109-1 (побои, неоднократно) or 110
(истязание): the Criminal Code has no separate article on systematic beatings.

From `ai-service/`, after `python -m scripts.ingest_laws`:

```
python -m scripts.search_check
```

It runs the search of `/ask` and needs the LLM variables from `.env`. It takes
about a minute, because the free tier allows few requests a minute.

### Results

Each step was measured on the same 13 questions (`search_check`, expected
article in the first 5 results):

| Step | Passed |
|---|---|
| One vector per article (title and text), full e5-small model | 8 of 13 |
| Law name and article number added to the passage | 7 of 13, reverted |
| Long articles split into parts of whole paragraphs, up to 1000 characters | 9 of 13 |
| Same, with the 8-bit quantized model (118 MB instead of 470 MB) | 9 of 13 |
| Before AAP-79: search by the question alone (`search_check --original`) | 9 of 13 |
| After AAP-79: search by the question and by its rewriting into legal terms (`search_check`) | 13 of 13 |

Before AAP-79 four questions failed: beatings over years (109-1, 110),
stalking (115-1), a court ban on living together (КоАП 54, Закон 61) and
forced marriage (125-1). In all four the user's words and the law's words
differ («следит», «заставляют выйти замуж» against «сталкинг», «принуждение к
вступлению в брак»).

### Choosing the approach (AAP-79)

13 questions are few, and an approach can fit them by chance. So 20 more
questions, mostly about other articles of the base, were written before the first
prompt was tried («Other» below). They were made up for this comparison, do
not come from the AAP-59 set and are not kept in the repository. The variants
were compared on 2026-12-20 on the vectors from `law_chunks`:

| Approach | Extra request to the LLM | Control | Other |
|---|---|---|---|
| Question alone | no | 9 of 13 | 13 of 20 |
| Separate vectors for article titles | no | 7–8 of 13 | 13 of 20 |
| Mean vector of the base subtracted | no | 7 of 13 | 16 of 20 |
| Word search (BM25) joined with vectors | no | 9 of 13 | 12 of 20 |
| Question put into fixed phrases («Ответственность и наказание: …») | no | 9–10 of 13 | 12–14 of 20 |
| Everyday questions written by the LLM for every article once, in advance | no | 11–12 of 13 | 14–16 of 20 |
| Rewriting, prompt 1: the question in the official language of the law | yes | 11 of 13 | 19 of 20 |
| Rewriting, prompt 2: two to four legal terms (chosen) | yes | 13 of 13 | 18 of 20 |
| Rewriting, prompt 3: three possible article titles | yes | 11 of 13 | 18 of 20 |

For the rewriting the table shows the chosen way to join the two searches: the
highest similarity of an article in either of them. Joining by places
(reciprocal rank fusion) gave 10–11 of 13 and 18–19 of 20.

- Everyday questions for every article cost nothing at the time of `/ask` and
  pass the 11 of 13, but they help much less with other questions, so the
  rewriting was chosen.
- A dictionary of synonyms («следит» → «сталкинг») was not tried: made for
  these 13 questions, it would pass them and not help with any other. For the
  same reason the prompt holds no legal terms and no examples.
- Prompt 2 was chosen after looking at both sets, so 13 of 13 and 18 of 20 are
  somewhat optimistic. Repeated three times, it gave the same rewritings.
- In several questions the expected article is only fourth or fifth, so there
  is little reserve.

### Time of the rewriting

66 rewriting requests, sent one in 5 s: median 0.6 s, but 9 of them took longer
than 2.5 s, the longest 8 s. With a limit of 4 s 7 would still be late, so the
limit is 2.5 s. About one question in seven is then searched by its own words,
with the quality of the «Question alone» row. `search_check` prints how many
questions were rewritten in time. In the run for the table above it was 12 of 13:
the question that was not rewritten passes without it.

The whole `/ask` on the 13 questions, run on a developer's computer with the
real Supabase and Gemini but without the token check: median 2.4 s, longest
3.6 s.

### Similarity threshold

`MIN_SIMILARITY` (0.75) cuts off nothing on the 13 questions, neither before
the change nor after it: the lowest similarity in the results is 0.799. It does
not stop unrelated questions either. Of six («Как приготовить борщ?», the
weather, football and so on) it stopped one before the change and none after
it, because the rewriting of an unrelated question is also in legal language:
«борщ» reaches 0.865, more than three of the 13 right articles have. No threshold
separates them, so the value was left as it is. An unrelated question is
refused by the answer prompt (rule 3), not by the threshold.

### What is never used for tuning

The question rewriting and its prompt are tuned only on these 13 questions and
the 20 from "Choosing the approach"; the similarity threshold only on the 13.
The 30 questions for judging the AI lawyer's answers are a separate set
(AAP-59, `docs/evaluation/ai-lawyer-questions.md`). It is used once, for the
final measurement in AAP-62, and never for tuning. If anything is changed
after that measurement, a repeated result is marked as not independent.
