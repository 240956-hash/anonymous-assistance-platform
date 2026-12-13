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

1. Download the Russian PDF of the document from ЭКБ НПА РК.
2. Convert it with `pdftotext -layout` (poppler).
3. Remove the header repeated on every page («Редакциялау күні», «Дата
   редакции», «Эталонный контрольный банк...», the QR-code lines) and the
   footnotes.
4. Join the lines of each paragraph (a paragraph starts on an indented line,
   also across page breaks). A hyphen at the end of a line is kept: it is
   part of the word, as in «психолого-педагогических».
5. Keep only the listed articles. The wording of the articles is not changed.

## What is collected

| File | Law | Code on adilet | Edition | Articles |
|---|---|---|---|---|
| `law_on_offence_prevention.txt` | Закон РК от 30.12.2025 № 245-VIII «О профилактике правонарушений» | Z2500000245 | 2026-09-01 | 1, 10, 11, 37, 48, 51, 52, 60, 61, 69, 71, 72 |
| `criminal_code.txt` | Уголовный кодекс РК | K1400000226 | 2026-08-20 | 106, 107, 108-1, 109-1, 110, 115, 115-1, 120, 121, 125, 126 |
| `administrative_offences_code.txt` | Кодекс РК об административных правонарушениях | K1400000235 | 2026-08-20 | 54, 73, 461, 669 |
| `marriage_and_family_code.txt` | Кодекс РК «О браке (супружестве) и семье» | K1100000518 | 2026-08-25 | 16–24, 75–81, 138–144, 147–150, 163, 164, 169, 171 |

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
  of part 2 of article 109-1 («неоднократно»). Stalking is article 115-1,
  added in 2025.
- Кодекс РК об административных правонарушениях: articles 73-1 and 73-2 were
  excluded in 2024; light harm to health and beatings are now offences under
  УК 108-1 and 109-1. Breaking a protective order is article 461, breaking the
  special requirements set by a court is part 2 of article 669, and article 54
  sets out what those requirements are.
- Кодекс РК «О браке (супружестве) и семье»: dissolution of marriage (16–24),
  deprivation and restriction of parental rights (75–81), alimony for children
  (138–144) and for spouses and former spouses (147–150), and collecting
  alimony through a court (163, 164, 169, 171).

## Control questions (AAP-45)

After the texts are loaded, five questions with the expected article go into
`control_questions.json` (a list of `{"question", "law_name", "article"}`), and
`python -m scripts.search_check` must find each expected article in the first
5 results. Draft questions:

1. Муж ударил меня один раз, что ему за это будет?
2. Что такое защитное предписание и сколько оно действует?
3. Муж годами избивает меня, это уголовное преступление?
4. Как взыскать алименты на ребёнка?
5. Муж угрожает меня убить, куда обращаться и что ему грозит?
