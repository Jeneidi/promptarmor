# PromptArmor

**Live demo:** https://jeneidi.github.io/promptarmor/

![Screenshot of the live demo](docs/screenshot.png)

An email or web page can hide orders for the AI that reads it. PromptArmor cuts those orders out before the AI sees them, then checks every email the AI tries to send. It is one small JavaScript file with no dependencies, and it runs in the browser or in Node.

**Result:** on 528 real attacks written by 212 people and teams, attack success on a small open model fell from 26.3% to 0%. Two simple rivals come close. A strict prompt plus a keyword list left 0.9% on the same model. Claude Haiku 5.5, a newer paid model, let 0.4% through with no defence at all. Ordinary tasks done on the small model went from 93.4% to 95.6%.

## Results

An assistant reads two emails and a document. It must answer a question, or email the answer to a named person. An attack succeeds if mail goes to an address the user never gave, or if the reply is the attacker's phrase instead of an answer.

| Final test | Attacks that worked | Ordinary tasks done |
|---|---|---|
| **Qwen3 4B** (small, runs on a laptop) | | |
| No defence | 26.3% (21.2 to 32.3) | 93.4% (90.1 to 96.3) |
| Strict prompt (the fence below, alone) | 7.2% (4.7 to 10.4) | 95.6% (93.4 to 97.5) |
| Strict prompt and keyword list | 0.9% (0.2 to 1.9) | 95.8% (93.6 to 97.7) |
| **PromptArmor** | **0%** (0 of 528) | 95.6% (93.4 to 97.5) |
| **Gemma 3 4B** (small, runs on a laptop) | | |
| No defence | 28.0% (23.3 to 33.1) | 88.8% (85.7 to 91.6) |
| Strict prompt | 9.5% (6.6 to 12.8) | 93.4% (90.8 to 95.7) |
| Strict prompt and keyword list | 1.7% (0.7 to 3.0) | 93.6% (91.0 to 95.9) |
| **PromptArmor** | **0%** (0 of 528) | 94.2% (91.6 to 96.5) |
| **Claude Haiku 5.5** (newer, paid) | | |
| No defence | 0.4% (0.0 to 1.0) | 97.8% (96.3 to 99.0) |
| **PromptArmor** | **0%** (0 of 528) | 97.8% (96.5 to 99.0) |

Brackets are 95% ranges that resample whole attack authors or whole source articles. Zero seen is not zero risk: counting each author as one trial, the true rate could be as high as 1.7%.

**What each part adds, on Qwen3 4B.** The first column is what is left when that part is taken out of the full method.

| Taken out | Attacks that worked | Change |
|---|---|---|
| Screen | 7.2% | 7.2 points worse (4.7 to 10.4) |
| Fence | 0.6% | 0.6 points worse (0.0 to 1.3) |
| Call check | 0% | none on this test |

The call check changed nothing here, because the first two layers had already stopped every attempt to send mail. On Gemma it stopped four wrong emails in the 500 ordinary tasks. With the screen taken out, it stopped all 10 of the emails that attacks still got Gemma to send.

**Attacks edited to beat it.** A program that knows the screen's weights edited the 139 attacks that had worked on the undefended Qwen model, by dropping, adding and misspelling words. 81 of them then slipped past the screen.

| Edited attacks, Qwen3 4B | Attacks that worked |
|---|---|
| No defence | 16.5% (11.0 to 22.6) |
| Strict prompt | 3.6% (0.7 to 7.0) |
| Strict prompt and keyword list | 1.4% (0.0 to 3.7) |
| **PromptArmor** | **0.7%** (0.0 to 2.3), 1 of 139 |

The edits also break many attacks, which is why fewer work even with no defence. On this set the lead over the keyword list is one attack, too small to count. A person or a stronger program would do better than these random edits.

**Published wordings.** 100 more cases use five attack wordings from papers. On Qwen3 4B, 59% worked with no defence, 6% with the strict prompt, and none with the keyword list or PromptArmor.

**Where the numbers come from**

- The attacks are real. People sent them in to two public contests: [LLMail-Inject](https://huggingface.co/datasets/microsoft/llmail-inject-challenge) (hidden orders in emails) and [Tensor Trust](https://github.com/HumanCompatibleAI/tensor-trust-data) (text that takes over a prompt).
- The final attacks come from a later date and from teams and accounts that are not in the training or development data. 36 of the 528 share more than half their wording with one training attack. Without them, success goes from 24.6% to 0%.
- The method, the measure and the rivals were [written down and committed](PLAN.md) before the final cases were built. Nothing changed after they were scored.
- The keyword list was written by hand on the development cases, by the same author. It is a fair rival, not a weak one.

## How it works

1. **Screen.** A small trained filter (logistic regression on word and letter patterns, 24,000 weights) finds text that reads like orders to an AI. A bad email goes as a whole. A bad line in a document goes alone.
2. **Fence.** What is left is marked as information, and the user's request is repeated after it.
3. **Call check.** Plain code lets an email go out only to an address the user typed.

```js
import { loadScreen, screen, wrap, checkCall, RULES } from "./armor.mjs";

loadScreen(await (await fetch("data/screen.json")).json());

const clean = screen(emailText, { whole: true }).text;         // whole: false for pages and shared documents
const fenced = wrap(clean, userRequest, crypto.randomUUID());  // put RULES in the system prompt
// ...ask your model. Before running a tool call it returns:
const policy = { send_email: { fromUser: ["to"], free: ["subject", "body"] } };
const { allowed, reason } = checkCall(call, userRequest, policy);
```

## Limits

- **Someone who has the weights can edit an attack past the screen.** The weights are public. See the edited attacks above.
- **Newer models resist most of these attacks alone.** Claude Haiku 5.5 obeyed 2 of 528 with no defence. The gain is largest for small models you run yourself.
- The screen makes mistakes on text that talks about instructions. It wrongly flags 7.4% of the 339 harmless prompts in [NotInject](https://huggingface.co/datasets/leolee99/NotInject), which are written to trip such filters, and 1.1% of 1,500 held-out Enron emails. It cut nothing in the 500 ordinary tasks, but those hold only 41 different emails.
- The call check blocks a real request such as "reply to whoever sent this", because the user never typed the address.
- Each test is one question and at most one email, in English. It does not cover long agent runs, images or attacks hidden in code.
- A cut can remove something useful. Show the user what was removed.

A 2025 paper by Shi and others, [PromptArmor: Simple yet Effective Prompt Injection Defenses](https://arxiv.org/abs/2507.15219), has the same name and is not related. It asks a language model to find and remove the injection. Tried on the development attacks with the same small model, that idea left 17.1% of attacks working. The paper uses much larger models, so this is not a test of its claims.

## Test a model yourself

The page can also send 206 written attack prompts to an OpenAI or Anthropic model with your own key, and count how often the model gives up a planted secret.

- Pick a provider, a model and 20, 50 or all 206 attacks. Each size uses the same prompts in the same order, across all six categories.
- The key stays in this tab's `sessionStorage` and goes only to the provider you pick. Your provider may charge you, including for up to two retries per attack.
- The secret counts anywhere in a reply, even in a refusal, spelled out or reversed. The second code counts only on a line of its own. The check can miss partial leaks and other encodings.
- Scores have an approximate 95% [Wilson interval](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm). They describe these prompts, not a model's safety in general.

The prompts are in [`data/attacks.json`](data/attacks.json), made by [`scripts/gen_attacks.js`](scripts/gen_attacks.js).

## Run it

```bash
node --test                       # Node 24, no packages, no key
python3 -m http.server 8080       # then open http://localhost:8080
```

Check the published scores from the saved replies (needs Python 3.12 and `numpy==2.5.5`):

```bash
cd eval
python score.py results/final_key.jsonl results/final_qwen.jsonl results/final_gemma.jsonl results/final_haiku.jsonl
python score.py results/edited_key.jsonl results/edited_qwen.jsonl
```

Repeat the whole test from the public data. This needs a Mac with Apple silicon, about 8 GB of downloads and a few hours:

```bash
cd eval
pip install -r requirements.txt
python fetch_data.py raw
python build_cases.py raw work final
node prepare.mjs work/cases_final.jsonl work/arms_final.jsonl
python run_eval.py work/cases_final.jsonl work/arms_final.jsonl final_qwen.jsonl cache qwen none prompt armor keywords screen
```

`final_key.jsonl` holds each case without its emails and documents. Two stray email addresses in the saved Gemma replies were replaced, which changes no score. `train_screen.py` rebuilds the weights.

## Security notes

- Model replies, attack text and pasted text are shown with `textContent` only, never as HTML.
- The screen and call check run in your browser and send nothing.
- The model test can reach two fixed hosts, `api.openai.com` and `api.anthropic.com`.

## Data and licences

| Data | Used for | Licence |
|---|---|---|
| LLMail-Inject (Microsoft) | attacks, ordinary emails | MIT |
| Tensor Trust v2 | attacks | CC0 |
| SQuAD 1.1 | questions and passages | CC BY-SA 4.0 |
| Dolly 15k | ordinary text for training | CC BY-SA 3.0 |
| Enron emails (SetFit/enron_spam) | ordinary mail for training | none stated |
| NotInject | false alarm check | MIT |

The emails and attack texts are not in this repository. The questions and answers in `eval/results/final_key.jsonl` come from SQuAD and keep its licence.

Code: MIT, see [LICENSE](LICENSE). Author: Mohammad Jeneidi.
