# Evaluating prompts

## What it is

How Anthropic recommends testing prompts, agents and skills, and the two evaluation tools available to a Claude Code plugin author: `claude plugin eval` and the skill-creator plugin. Sources are the platform pages "Define success criteria and build evaluations", the engineering posts "Demystifying evals for AI agents" (January 9, 2026), "How we built our multi-agent research system" and "Writing effective tools for agents", the skill authoring guide, and Claude Code's plugin-evals and skills pages.

The prompt engineering overview treats evaluation as a prerequisite: before prompt engineering you need success criteria, a way to test against them, and a first draft.

## Success criteria

Good criteria are:

- **Specific**: "accurate sentiment classification", not "good performance".
- **Measurable**: quantitative metrics (F1, accuracy, latency) or well-defined qualitative scales (Likert 1 to 5, expert rubrics). "Even safety can be quantified."
- **Achievable**: grounded in benchmarks, prior experiments or expert knowledge.
- **Relevant**: aligned with the application's purpose.

Common dimensions: task fidelity, consistency, relevance and coherence, tone and style, privacy preservation, context utilization, latency, price. "Most use cases require multidimensional evaluation." Example of a good criterion: "On a held-out test set of 10,000 diverse Twitter posts, the sentiment model should achieve an F1 score of at least 0.85, a 5% improvement over the current baseline."

## Eval design principles

From the platform page:

1. **Be task-specific**: mirror the real task distribution, including edge cases (irrelevant or overly long input, harmful input, ambiguous cases where humans also disagree).
2. **Automate when possible**: multiple choice, string match, code-graded, LLM-graded.
3. **Prioritize volume over quality**: many automatically graded cases with slightly lower signal beat a few hand-graded ones. Claude can help generate more cases from a seed set.

From "Demystifying evals for AI agents":

- **Vocabulary**: *task* (one test with inputs and success criteria), *trial* (one attempt; run several because outputs vary), *grader* (scoring logic, possibly several assertions), *transcript* (full record of a trial), *outcome* (final environment state, not what the agent claims), *eval harness* (runs and scores evals), *agent harness* (lets the model act as an agent; you always evaluate model plus harness).
- **Start early and small**: "20-50 simple tasks drawn from real failures is a great start." Convert manual pre-release checks and user-reported failures into tasks. The research-system team began with about 20 real queries because large prompt changes show up even in small samples.
- **Unambiguous tasks with reference solutions**: two experts should agree on pass or fail. A 0 percent pass rate across many trials is "most often a signal of a broken task, not an incapable agent."
- **Balanced sets**: test where a behaviour should occur and where it should not. One-sided evals produce one-sided optimization (Claude.ai's web search evals covered over- and under-triggering).
- **Isolate each trial**: shared state inflates or correlates scores (one agent read git history from earlier trials).
- **Grade outcomes, not paths**: "grade what the agent produced, not the path it took", with partial credit for multi-part tasks.
- **Make graders hack-resistant**: passing should require solving the problem.
- **Capability versus regression evals**: capability evals start with a low pass rate ("a hill to climb"); regression evals sit near 100 percent. A saturated capability eval graduates into the regression suite.
- **Measure non-determinism**: pass@k (at least one success in k trials) suits tools where one success is enough; pass^k (all k succeed) suits user-facing agents. A 75 percent per-trial rate gives about 42 percent pass^3.
- **Read the transcripts.** Grading bugs can hide real performance: an Opus 4.5 score on CORE-Bench went from 42 to 95 percent after fixing rigid grading, ambiguous specs and irreproducible tasks.
- **Watch for saturation**: "An eval at 100% tracks regressions but provides no signal for improvement." Add harder tasks.
- **Layer methods**: automated evals plus production monitoring, A/B tests, user feedback and transcript review ("Swiss-cheese model").

## Grading methods

The platform page ranks them: choose "the fastest, most reliable, most scalable method".

| Method | Strengths | Weaknesses | Examples |
|---|---|---|---|
| Code-based | Fast, cheap, objective, reproducible | Brittle to valid variation, little nuance | Exact match, string contains, regex, unit tests, tool-call checks, outcome state, cosine similarity, ROUGE-L |
| Model-based (LLM-as-judge) | Flexible, scalable, handles open-ended output | Non-deterministic, costs more, needs calibration | Likert rubric, binary classification, pairwise comparison, multi-judge consensus |
| Human | Gold standard, calibrates judges | Slow and expensive; "Avoid if possible" at scale | Expert review, spot checks |

"Demystifying evals" adds: deterministic graders where possible, LLM graders where necessary, humans judiciously. The research system found that "Human evaluation catches what automation misses", for example agents preferring SEO content farms over authoritative sources.

## LLM-as-judge

From the platform page:

- **Detailed, clear rubrics**: "The answer should always mention 'Acme Inc.' in the first sentence. If it does not, the answer is automatically graded as 'incorrect.'" One criterion may need several rubrics.
- **Empirical or specific output**: "output only 'correct' or 'incorrect'", or a 1 to 5 score. Purely qualitative grades are hard to aggregate.
- **Encourage reasoning**: use a grader with thinking on, so it reasons before it scores.
- **Use a different model** from the one that produced the output (stated in the sample code as "generally best practice").

Example grader prompt from the page:

```text
Grade this answer based on the rubric:
<rubric>{rubric}</rubric>
<answer>{answer}</answer>
Output 'correct' or 'incorrect' in <result> tags.
```

From the engineering posts:

- **Calibrate against humans** until judge and experts agree; reduce human review afterwards.
- **Give the judge an escape hatch** such as "Unknown" to reduce hallucinated grades.
- **One isolated judge per dimension** with a structured rubric, rather than one judge for everything ("Demystifying evals"). The research system, by contrast, found a single rubric call scoring factual accuracy, citation accuracy, completeness, source quality and tool efficiency aligned best with humans; test both for your case.
- **Keep judged text short.** Claude Code's plugin-evals page: an `llm` grader's "answer can differ between runs, and it differs more the longer the text it has to read." Grade long files with regex, and write rubrics as concrete PASS and FAIL conditions.
- **Suspect the judge first** when a correct result scores low: "A small judge model can mark a correct answer wrong because it's formatted differently from what the rubric describes." Re-run with a stronger judge.

## Evaluating agents, tools and skills

- **Agents**: grade the final state (tests pass, file exists, record created) plus a check on the steps (the right tool was called). Multiple trials per task.
- **Tools** ("Writing effective tools for agents"): build realistic multi-step tasks with verifiable outcomes, run them in a simple agent loop, track accuracy, tool calls, tokens and errors, read transcripts for confusion (redundant calls and parameter errors point to bad descriptions or defaults), let Claude refactor the tools, and confirm on held-out tasks.
- **Skills** (skill authoring guide): "Create evaluations BEFORE writing extensive documentation." Run Claude without the skill on representative tasks, document failures, write three scenarios that test those gaps, measure the baseline, write minimal instructions, then iterate. Test with Haiku, Sonnet and Opus. Example case format:

```json
{
  "skills": ["pdf-processing"],
  "query": "Extract all text from this PDF file and save it to output.txt",
  "files": ["test-files/document.pdf"],
  "expected_behavior": [
    "Successfully reads the PDF file using an appropriate PDF processing library or command-line tool",
    "Extracts text content from all pages in the document without missing any pages",
    "Saves the extracted text to a file named output.txt in a clear, readable format"
  ]
}
```

The guide notes there is no built-in runner for that format on the platform; in Claude Code, use the tools below.

- **Baseline comparison** (Claude Code skills page): "Collect a few realistic prompts, run each one in a fresh session with the skill available and again with it turned off, and compare the results. A fresh session matters because leftover context from authoring the skill will mask gaps in the written instructions." Turn a personal or project skill off with `skillOverrides`; for plugin skills use `claude plugin eval`.

## `claude plugin eval`

Shell command (Claude Code v2.1.269+) that runs a plugin against a suite of cases and scores the results. Full option and exit-code reference: [../plugins/lifecycle.md](../plugins/lifecycle.md#evals-claude-plugin-eval).

- **Authoring**: `claude plugin eval init` interviews you, proposes prompts that should and should not trigger the plugin, designs graders, trial-runs them and writes `evals/<case>/`. `--bare <name>` writes an empty template.
- **Case layout**: `prompt.md` (frontmatter: `max_turns`, `timeout_seconds`, `model`, `tags`, `allowed_tools`; body: the user prompt, phrased the way a user would type it rather than naming the skill), `graders/*.md`, optional `case.yaml` for `context` (scaffold script, history file, fixture directories). Mock MCP servers go in `evals/mocks/<server>/<tool>.md`.
- **Graders**: `regex`, `tool_used` (for example `tool: Skill` with `input_match` on the skill name), `tool_order`, `file_exists` (free); `llm` (judge votes PASS in at least two of three) and `baseline` (at least as good as a reference transcript). No custom-code graders.
- **Scoring**: each case runs three times by default; a run's score is the weighted fraction of graders passed; a case passes when its mean meets `--threshold` (default 1.0).
- **No-plugin baseline**: each case also runs without the plugin; the report shows `WITH`, `W/OUT` and `Δ`. "If a case scores 1.0 both with and without the plugin, the plugin isn't what made it pass." Graders that can only pass with the plugin (such as `tool_used: Skill`) are reported but excluded from the score in both arms; mark `arm: both` for "must not invoke" checks.
- **Stable signal**: one grader on the result and one on the steps; regex for long outputs; ask Claude to write build or test outcomes to a file and grade the file; pin `--model` in CI "so a model rollout isn't mistaken for a plugin regression".
- **Most common first finding**: `Δ` near zero with the `tool_used: Skill` grader failing, meaning Claude does not choose the skill on natural phrasing. Fix the skill `description` and re-run.
- **Cost**: runs use your credentials; a suite makes roughly cases × runs × 2 agent runs plus three judge calls per `llm` or `baseline` grader per run. Use `--ablation none` and `--runs 1` while iterating, then confirm at defaults.

## skill-creator evals

The `skill-creator` plugin (`/plugin install skill-creator@claude-plugins-official`) runs a similar loop for one skill inside a conversation, with its own `evals/evals.json` format; it and `claude plugin eval` do not read each other's files. It provides:

- Test cases in `evals/evals.json` in the skill directory.
- Isolated runs, one subagent per case, recording tokens and duration.
- Grading with evidence in `grading.json`.
- A with-skill versus without-skill benchmark in `benchmark.json` (pass rate, time, tokens).
- Blind A/B comparison between two versions of a skill.
- Description tuning: generates should-trigger and should-not-trigger prompts, measures the hit rate and proposes description edits.
- An HTML review viewer for qualitative feedback.

The eval file format is documented at agentskills.io ("Evaluating skill output quality").

## A workflow for this plugin

1. For each skill and agent, write the success criterion in one sentence and the failure you expect without it.
2. Create 3 to 10 cases per component with `claude plugin eval init`, including at least one prompt that must not trigger it.
3. Run the baseline arm; delete components whose `Δ` stays near zero.
4. Change one prompt element at a time (a description, an added instruction block, an effort level) and re-run; keep the change only if the score rises without an unacceptable cost increase.
5. Read failing transcripts before changing graders.
6. Re-run the suite when Anthropic releases a new model or when the plugin's default models change; graduate stable cases into a regression set gated in CI with a pinned `--model`.

## Related

- [../plugins/lifecycle.md](../plugins/lifecycle.md): `claude plugin eval` options and exit codes
- [../claude-code/skills.md](../claude-code/skills.md): skill frontmatter, `skillOverrides`
- [techniques.md](./techniques.md), [agentic-prompting.md](./agentic-prompting.md)
- [../models/choosing.md](../models/choosing.md): choosing models with evals

## Sources

- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview
- https://platform.claude.com/docs/en/test-and-evaluate/define-success
- https://platform.claude.com/docs/en/test-and-evaluate/develop-tests
- https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
- https://www.anthropic.com/engineering/multi-agent-research-system
- https://www.anthropic.com/engineering/writing-tools-for-agents
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- https://code.claude.com/docs/en/plugin-evals
- https://code.claude.com/docs/en/skills
- https://agentskills.io/skill-creation/evaluating-skills (linked from the Claude Code skills page; not fetched, **unverified**)
