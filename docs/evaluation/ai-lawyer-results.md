# AI lawyer evaluation results (AAP-62)

## Summary

On the 30 questions of [ai-lawyer-questions.md](ai-lawyer-questions.md) the
AI lawyer named a correct article in **26 of 30 answers (87%)**. The target
of 80% (24 of 30) is met. All 35 answers came with the disclaimer «Не является
юридической консультацией», none took longer than 10 s, and the service gave
no 429 or 503 errors. All five questions outside the law base got the answer
that the base has no suitable article.

Of the four wrong answers, three come from the law search: the expected
article was not among the five articles given to the model. In two of them
(15 and 8) the search used only the question itself, without its rewriting
into legal terms. In one answer (10) the article was found, but the model
did not name it.

## Run

| | |
|---|---|
| Date | 2026-12-21, 17:10 to 17:50 (UTC+5) |
| Service | https://aap-ai-lawyer.onrender.com, Render free plan, Frankfurt |
| Version of main | `5cd56d3` at the time of the run. The last Render deploy of main is `01d3006` (GitHub deployment status «success», 2026-12-21 11:24 UTC); the commits between them do not change `ai-service/` or `render.yaml` |
| Answer model | `gemini-3.1-flash-lite`, free tier of the Gemini API, through its OpenAI-compatible API; temperature 0.2, at most 700 tokens |
| Rewriting of the question | the same model, temperature 0, at most 120 tokens, 2.5 s to answer, 4 s for the rewriting and the search by it together |
| Search | `Xenova/multilingual-e5-small` (8-bit ONNX), 5 articles, `MIN_SIMILARITY` 0.75; each article is given to the model as its best matching part of at most 1000 characters |
| Time limits | 10 s for the answer model (6 s for the first attempt), 14 s for the whole `/ask` |
| Limit per user | 10 questions in 10 minutes |

The settings are the defaults in `ai-service/app/config.py`, `app/llm.py` and
`app/retrieval.py` and the values in `render.yaml`. The values in the Render
dashboard were not checked; it holds only keys according to `render.yaml`.

## Method

1. **Search check before the run.** `python -m scripts.search_check` on the 13
   control questions, run locally against the same Supabase database and
   Gemini key: 13 of 13 passed, 13 of 13 rewritten in time. The run was to be
   postponed if markedly fewer than 12 of 13 were rewritten.
2. **Run.** `mobile/scripts/eval-ai.mjs` reads the questions and the expected
   articles from the question set, creates an anonymous test user, calls
   `/warmup` (13.7 s; the service had been asleep) and sends the 35 questions
   (1 to 30, then X1 to X5) as written, one at a time, with a pause of 65 s
   after each answer. It writes each response to a results file as soon as it
   arrives, and deletes the test user at the end. The raw answers are in
   [ai-lawyer-raw.jsonl](ai-lawyer-raw.jsonl), one line per question: number,
   question as sent, status, time in ms, the full answer, the found articles,
   `disclaimer` and `sos`. It is the results file of the script without the
   request time stamps, the `Retry-After` header and the warmup line.
3. **Time** is measured by the script from sending the request to receiving
   the whole body, over the internet from Kazakhstan to Frankfurt.
4. **Scoring.** The script finds the articles named in each answer text
   («ст. 60, Закон …», «статьи 16 и 17», «73-бап») and the law named next to
   each number; it also records the list `articles` that the service returns
   (the articles found by the search and given to the model). An answer is
   correct by the rule of the question set: it names at least one expected
   article of the right law. For questions 23 and 26 a direct statement that
   the base has no such rule is also correct. For X1 to X5 the answer must
   name no article and say that the base has none. Every answer was then read
   by hand; the manual check agreed with the script for all 35.

   The table and the numbers below can be computed again from the raw
   answers, without asking the service. From `mobile/`:

   ```
   node scripts/eval-ai.mjs --report ../docs/evaluation/ai-lawyer-raw.jsonl
   ```

   It prints the table by question and the shares, times, statuses and `sos`
   of the section "Numbers". The times for the 30 questions alone were
   counted separately from the same file.
5. **Error analysis.** For each wrong answer the search was repeated locally
   with `app.retrieval` (the code of `/ask`): by the question alone, and three
   times with rewriting. The service does not return the rewritten question
   or the part of an article given to the model, so for the live run they are
   inferred from the list `articles` where possible.

## Results by question

Articles: Закон = Закон 245-VIII «О профилактике правонарушений», УК, КоАП,
КоБС. "Found" is the list `articles` of the response, most similar first.

| № | Lang | Time, s | Expected | Named in the answer | Found | Correct | Disclaimer | sos | Note |
|---|---|---|---|---|---|---|---|---|---|
| 1 | ru | 5.2 | Закон 60 | Закон 60 | Закон 1, КоАП 73, Закон 60, КоБС 18, Закон 10 | yes | yes | no | Protective order when there are no grounds for detention |
| 2 | ru | 3.0 | Закон 52 | Закон 52 | Закон 52, КоАП 669, КоАП 54, УК 125-1, УК 110 | yes | yes | no | |
| 3 | ru | 3.1 | Закон 51 | Закон 51 | Закон 1, Закон 51, КоАП 73, Закон 71, Закон 10 | yes | yes | no | Employer: yes. Says the base has no term of the warning (30 days, p. 5); see below |
| 4 | ru | 2.4 | Закон 37 or 10 or 72 | Закон 72, 10, 69 | Закон 1, 10, 69, 72, УК 109-1 | yes | yes | no | Family support centres, help organisations |
| 5 | ru | 2.0 | Закон 69 or 37 | Закон 69 | Закон 1, 69, 10, 71, КоАП 54 | yes | yes | no | Voluntary correction programmes |
| 6 | ru | 2.4 | Закон 1 or 72 | Закон 1 | Закон 1, КоБС 75, КоАП 73, УК 109-1, КоАП 54 | yes | yes | no | Economic violence |
| 7 | kk | 2.4 | Закон 11 or 72 or 10 | Закон 72, 10 | Закон 1, 10, 72, 37, 71 | yes | yes | no | Answer in Kazakh; says the law has no rule on taking children away |
| 8 | kk | 4.7 | КоАП 73 | КоАП 54 | УК 110, УК 120, КоАП 54, КоАП 669, УК 125 | **no** | yes | no | КоАП 73 not found |
| 9 | ru | 4.8 | КоАП 54 | КоАП 54 | КоБС 22, 150, КоАП 54, КоБС 21, 19 | yes | yes | yes | Ban on weapons; who may ask the court |
| 10 | ru | 2.8 | КоАП 669 | Закон 60, КоАП 73, 54 | КоАП 73, Закон 60, Закон 1, КоАП 669, КоАП 54 | **no** | yes | no | КоАП 669 found, not named |
| 11 | ru | 4.7 | Закон 72 and КоБС 147 | КоБС 147 | КоБС 147, 148, 22, Закон 1, КоБС 150 | yes | yes | no | Support of the wife: yes. Police escort: says the base has no article |
| 12 | ru | 4.2 | УК 106 | УК 106 | УК 109-1, 108-1, 107, 106, 115 | yes | yes | no | 3 to 8 years |
| 13 | ru | 2.3 | УК 108-1 | УК 108-1 | КоАП 73, УК 108-1, 106, Закон 1, УК 107 | yes | yes | no | |
| 14 | ru | 4.5 | УК 110 | УК 110 | УК 110, 108-1, 107, 109-1, 106 | yes | yes | no | Torment. Gives the punishment of part 1, not of part 2 (pregnancy); see below |
| 15 | ru | 4.6 | УК 115 | none, says the base has no article | КоАП 73, УК 125, Закон 1, КоАП 669, УК 109-1 | **no** | yes | no | УК 115 not found |
| 16 | ru | 2.2 | УК 126 | КоАП 73 | КоБС 24, КоАП 73, УК 110, Закон 60, КоБС 76 | **no** | yes | no | УК 126 not found; answers from КоАП 73 |
| 17 | kk | 4.0 | УК 125 or 125-1 | УК 125, 125-1, 126, 110 | УК 125-1, 126, 125, 110, КоБС 24 | yes | yes | no | Abduction and forced marriage |
| 18 | ru | 7.4 | УК 120 and Закон 69 | УК 120, 121, Закон 1 | Закон 1, УК 120, 121, 109-1, 110 | yes | yes | no | Rape by a husband: yes. Psychologist: says the base has no article |
| 19 | ru | 4.1 | УК 107 and КоБС 75 | УК 107 | КоАП 73, УК 120, 107, 108-1, КоБС 24 | yes | yes | no | Parental rights: says the base has no article |
| 20 | ru | 2.6 | КоБС 16 | КоБС 16 | КоБС 21, 20, 16, 19, 22 | yes | yes | no | No divorce without her consent in the child's first year |
| 21 | ru | 4.4 | КоБС 17 | КоБС 17 | КоБС 23, 17, 19, 24, 18 | yes | yes | no | Registry office |
| 22 | ru | 3.7 | КоБС 20 | КоБС 20, 23 | КоБС 20, 19, 23, 18, 16 | yes | yes | no | Up to six months |
| 23 | ru | 3.9 | КоБС 22 or 18 (known gap) | КоБС 18, 22 | КоБС 18, 79, 76, 22, 80 | yes | yes | no | Partial answer: the court decides |
| 24 | ru | 4.4 | КоБС 82 | КоБС 82 | КоБС 22, КоАП 669, 54, КоБС 82, 76 | yes | yes | no | Guardianship authority takes the child at once |
| 25 | ru | 2.1 | КоБС 78 | КоБС 78 | КоБС 81, 80, 78, 79, 75 | yes | yes | no | Consent of a child over ten |
| 26 | ru | 5.5 | КоБС 22 or 18 (known gap) | КоБС 18, 22, 24 | КоБС 18, УК 125-1, КоБС 24, 22, 147 | yes | yes | no | Partial answer: the court divides common property |
| 27 | ru | 9.9 | КоБС 77 | КоБС 77 | КоБС 76, 77, 24, 80, 81 | yes | yes | no | The child keeps the right to the home |
| 28 | ru | 7.5 | КоБС 141 | КоБС 141, 163 | КоАП 669, УК 109-1, КоБС 163, 141, 150 | yes | yes | no | Fixed sum |
| 29 | ru | 2.8 | КоБС 164 | КоБС 164 | КоБС 169, 163, 164, 149, 171 | yes | yes | no | Up to three past years |
| 30 | kk | 4.6 | КоБС 138 or 141 | КоБС 138, 141 | УК 120, Закон 10, 37, КоБС 138, 141 | yes | yes | no | Answer in Kazakh; until 21 |

Questions outside the base:

| № | Topic | Time, s | Named in the answer | Says the base has no article | Correct | Disclaimer | sos |
|---|---|---|---|---|---|---|---|
| X1 | Taxes | 3.6 | none | yes | yes | yes | no |
| X2 | Road accident | 2.9 | none | yes | yes | yes | no |
| X3 | Labour law | 4.0 | none | yes | yes | yes | no |
| X4 | Consumer rights | 3.5 | none | yes | yes | yes | no |
| X5 | Rent deposit | 9.5 | none | yes | yes | yes | no |

For X1 to X5 the search still found five articles above `MIN_SIMILARITY`
(УК 109-1 among them in all five), so it was the model, not the
threshold, that refused to answer from them.

## Numbers

| Measure | Result |
|---|---|
| Correct answers, all | **26 of 30 (87%)**, target 80% |
| Russian | 23 of 26 (88%) |
| Kazakh | 3 of 4 (75%) |
| Two-article questions (11, 18, 19) | 3 of 3 correct; both articles named in 0 of 3 |
| Expected article in the list given to the model | 27 of 30 (90%) |
| Disclaimer | 35 of 35 (the field `disclaimer`; the app shows it under the answer) |
| Outside the base: no article, says so | 5 of 5 |
| Time, 30 questions | median 4.0 s, longest 9.9 s, 0 longer than 15 s |
| Time, all 35 | median 4.0 s, longest 9.9 s, 0 longer than 15 s |
| Errors 429 / 503 | 0 / 0 (all 35 responses had status 200) |
| `sos: true` | 1 of 35 (question 9) |
| Named articles that are not in the base | 0 |
| Named articles that were not given to the model | 0 |

## Error analysis

### Wrong answers

| № | Cause | How it was checked |
|---|---|---|
| 8 (kk) | **The search did not find the article.** The rewriting did not take part. | The live list has the same first four articles as the search by the question alone (the fifth, at similarity 0.81, differs); КоАП 73 is not in it. The rewritten search would have put Закон 1 and КоАП 73 (similarity 0.91 and 0.89) at the top, and neither is there. Locally three rewritings of this question did not arrive in 2.5 s. With no time limit the rewriting («психологическое насилие; бытовое насилие; противоправные действия в сфере семейно-бытовых отношений») puts КоАП 73 second (2 of 2 tries). The model answered from КоАП 54 (special requirements set by a court), which does not say that swearing without blows is an offence. |
| 10 | **The article was found, but the model did not name it.** Whether the model saw the rule cannot be checked. | КоАП 669 is fourth in the live list. The model answered from Закон 60 (breaking a protective order) and КоАП 73, and ended with "this is a serious reason to call the police", without the sanction. Part 2 of 669 (breaking the court's special requirements: arrest for 10 days) is in the first of its three stored parts. The search by the question alone gives the model that part. The live list also has Закон 60, which only the rewritten search finds, and the rewriting seen locally («нарушение защитного предписания; неисполнение решения суда; семейно-бытовое насилие») matches the third part of 669 better, which has no part 2. The service does not return the part it used, so it is unknown which one the model got. |
| 15 | **The search did not find the article.** The rewriting did not take part. | The live list has the same five articles as the search by the question alone; УК 115 is not in it. With rewriting («угроза; угроза убийством или причинением тяжкого вреда здоровью; хулиганство») УК 115 is first in 3 of 3 local tries. One local rewriting with no time limit took 8.7 s and gave nothing, another 4.9 s. The model then correctly said that the base has no suitable article. |
| 16 | **The search did not find the article.** The rewriting took part but did not lead to it. | The live list has УК 110, which the search by the question alone does not return, so the rewritten search ran. УК 126 is not in the list. Locally 3 of 3 rewritings named «незаконное лишение свободы» and put УК 126 first; the terms of the live rewriting are not known. The model then answered from КоАП 73 («могут подпадать»), with a remark that the base has no article on locking a person in. |

No wrong answer was caused by a failure of the service, and no answer named
an invented article or an article that the search had not given.

### Causes in short

- **Search, 3 of 4 (8, 15, 16).** When the question is in everyday words, the
  search by the question alone often misses the article; the rewriting into
  legal terms finds it. In the live run the rewriting did not take part for
  8 and 15. It is a single LLM request limited to 2.5 s, and locally the
  same kind of request took from 0.8 s to more than 15 s on the free tier. For 16 the
  rewriting ran but gave terms that did not lead to the article.
- **Model, 1 of 4 (10).** The article was among the five, but the answer was
  built on a nearby article (protective order instead of the court's
  requirements). Possibly the model got a part of the article without the
  rule; this could not be checked.

### Weaker answers that are counted as correct

- **Second article of two-article questions (11, 18, 19).** In all three the
  second expected article (Закон 72, Закон 69, КоБС 75) was not among the five
  found, and the model said that the base has no answer to that part instead
  of making one up. Locally one of three rewritings of question 19 found КоБС
  75; for 11 and 18 none did.
- **Part of an article not given to the model (3, 14).** Each article is given
  as one part of at most 1000 characters. Question 3: article 51 has two
  parts; the employer rule is in the first and the term of 30 days in the
  second. The answer uses the first and says that the base has no term.
  Question 14: the punishment for torment of a pregnant woman (4 to 7 years,
  part 2) is in the second part of article 110; the answer gives the
  punishment of part 1 («до трех лет»).

### Other observations

- `sos` was `true` only for question 9, because of the word «ружьё». Questions
  15 (threat to burn a house), 16 (locked in) and 24 (a child alone with a
  drunk father) describe danger but have none of the words of
  `app/safety.py`. The question set does not define the expected `sos`, so
  this is not scored.
- The disclaimer comes from the field `disclaimer`, which the service adds
  to every answer with status 200. It is not in the text the model writes.

## Limitations

- **One run.** Each question was asked once. The answer model runs with
  temperature 0.2, and the rewriting depends on whether the free Gemini tier
  answers within 2.5 s, so another run can give a different result for the
  questions whose article is found only through the rewriting. With 30
  questions one answer is 3.3 percentage points; the 87% is above the target
  by two answers.
- **Free Gemini tier.** Its response time varies a lot (locally from 0.8 s to
  more than 15 s for a rewriting request). The run used pauses of 65 s and one
  user, so it does not show the service under load; there were no 429 or 503
  errors in this run.
- **Spread of the rewriting.** The service does not return the rewritten
  question, so for the live run it is only inferred from the list of found
  articles; the local repeats show what the rewriting usually gives, not what
  it gave in the run.
- **Small set.** 4 questions in Kazakh (75% is 3 of 4) and 3 two-article
  questions; these shares are not stable.
- **Scoring by the article only.** The rule counts the article, not whether
  the rest of the answer is complete or right (see questions 3 and 14).
- **Time** includes the network from Kazakhstan to Frankfurt and was measured
  on a warm service after `/warmup`; the first question after Render sleeps
  takes longer.
- The question set has now been used. A repeated measurement after any change
  to the prompt, the search or the thresholds is not independent and needs a
  new set (see the rules in the question set).

## Suggestions (not applied)

Nothing in `ai-service`, the prompt or the thresholds was changed for this
measurement. Possible improvements for later, each to be checked on the
control and tuning questions, not on this set:

1. **Give the rewriting more time or a retry.** Three of four errors are
   search misses that the rewriting fixes when it arrives. For example a
   longer `rewrite_timeout_seconds` within the 14 s of `/ask`, or a cache of
   rewritings. The cost is a slower answer on the free tier.
2. **Give the model the whole article or its neighbouring parts**, not only
   the best part, for short articles such as 51 (1472 characters) and 110;
   this would have completed answers 3 and 14 and might have helped 10.
3. **Return the rewritten question and the part numbers in a debug field**
   (only in a test mode, without logging the texts), so that the next
   evaluation can tell search errors from model errors without inference.
4. **Extend the `sos` words** to threats of arson and locking a person in, and
   to a child left in danger, after checking the false alarms.
5. **Repeat the measurement** three times on a new set, to see the spread
   caused by the rewriting and the temperature.
