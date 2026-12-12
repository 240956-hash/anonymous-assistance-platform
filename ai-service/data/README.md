# Law texts for the AI lawyer

Texts are collected in AAP-57 from the official portal adilet.zan.kz and
loaded into Supabase by `scripts/ingest_laws.py` (AAP-45).

## File format

One `.txt` file per law (UTF-8). The first three lines are the header; the
text copied from adilet.zan.kz follows, in Russian:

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
- `edition`: the date of the edition the text was copied from, as shown on
  the portal (YYYY-MM-DD).
- Every article starts on its own line with `Статья N.` (`N` may be `109-1`).
  Chapter headings may stay; they are not stored. Notes and footnotes such as
  «Сноска. Внесены изменения...» are better removed.
- For a code, only the chapters and articles listed below go in the file.

## What to collect (draft for AAP-57, to agree between Danial and Aktoty)

Check every article number on the portal: the rules on domestic violence were
changed in 2024, and some articles were added or renumbered.

1. Закон РК «О профилактике бытового насилия»: the whole law.
2. Уголовный кодекс РК: offences against health and freedom that domestic
   violence cases are charged under: causing serious, moderate and light harm
   to health (106, 107, 108), beatings (109 and the article on systematic
   beatings added in 2024), torture (110), threat (115), rape and violent acts
   of a sexual nature (120, 121), kidnapping (125), unlawful deprivation of
   liberty (126).
3. Кодекс РК об административных правонарушениях: unlawful acts in family and
   household relations (73) and the articles on breaking a protective order
   and the special requirements set by a court.
4. Кодекс РК «О браке (супружестве) и семье»: dissolution of marriage,
   maintenance (alimony) of spouses and children, deprivation and restriction
   of parental rights.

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
