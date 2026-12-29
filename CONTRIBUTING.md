# Contributing

Thanks for helping. Bug reports and small, focused pull requests are the easiest to review.

## Before you open a pull request

```bash
npm install
npm run lint
npx tsc --noEmit
npm test
npm run test:e2e   # needs Google Chrome; runs against fake job sites, no AI
```

- Tests use the fictional person in `perfil.example.json`. Never put real personal data in code, tests, fixtures, screenshots or issues.
- Code comments and the interface are in Brazilian Portuguese.
- If you add a job source, save one sample response in `tests/fixtures/` with names and contacts removed.

## Rules the project does not break

1. TENET never clicks the submit button on a job site.
2. Application emails become Gmail drafts. They are never sent automatically.
3. The AI never adds a fact to a resume that is not in the profile.
4. ID numbers and street address never go to an AI.
5. The extension does not run on LinkedIn.
