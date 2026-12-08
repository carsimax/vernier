---
name: work-unit-commits
description: "Use whenever you create a git commit. Cuts history into reviewable work-unit commits: one behaviour per commit with its tests and docs, about 400 authored lines per slice, high-risk units committed alone, Conventional Commits messages. Use when committing, deciding what goes in each commit, splitting a feature into slices, or when a branch approaches about 400 changed lines."
when_to_use: "The user asks to commit; authorized large work reaches the end of a task on a feature branch; a Vernier commit slice notice says the slice is past 400 lines; planning a PR."
---

# Work-unit commits

A reviewer should understand each commit from its diff and message alone, and be able to revert it alone.

## When to commit

Commit when the user asks, on the branch they are on unless they say otherwise. During authorized large work, commit at the end of each task on a feature branch, creating one first if you are on the default branch. Pushing, opening pull requests and merging stay with the user.

Several independent changes in one request are several commits, even when the user says "commit them" in one breath.

## What goes in a commit

- **One deliverable unit:** a behaviour, a fix, a migration or a documentation change. Never split by file type (models, then services, then tests): those commits do not work alone.
- **Tests go with the behaviour they verify, and docs with the visible change they describe.** The repository makes sense with only this commit applied.
- **A high-risk unit gets its own commit**: data or migrations, security, public contracts, concurrency, delivery or CI (items 1 to 5). Then it can be reviewed and reverted alone.
- **Leave unrelated changes out.** Stage paths explicitly, never `git add -A` over a tree with someone else's edits.

## Size

Aim for about 400 authored lines (additions plus deletions, lock and generated files excluded) per slice of commits. It is a measure of reviewer effort, not a gate:

- keep a unit whole when splitting would break it;
- never drop tests, comments or docs, or compress code, to fit;
- after each commit, Vernier reports the branch's running count. Past the slice, record the boundary in the feature document's `## Log`. When the user asks to publish, offer stacked pull requests of reviewable size or one pull request with the size noted, and let them choose.

## Message

Conventional Commits: `type(scope): outcome`, in the imperative, stating what changes for the user, not the file list. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`. Follow the repository's own convention when it has one (read `git log --oneline -10`).

Weak: `add models`, `add services`, `add tests`.
Better: `feat(auth): validate session tokens`, then `feat(auth): require a valid token at login`, each with its tests.

## Before committing

Run `git diff --cached --stat` and `git log --oneline -5`. Confirm the commit has one purpose, carries its tests and docs, and could be reverted alone. For tracked work, note the commit hash on the task line in the feature document.
