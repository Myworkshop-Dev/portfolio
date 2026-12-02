# How to update your portfolio

All your content lives in the **`src/data/`** folder. You never need to touch the design code.

| What to change | File |
|---|---|
| Name, title, bio, stats, hobbies, email, LinkedIn, GitHub | `src/data/profile.js` |
| Skills | `src/data/skills.js` |
| Jobs and job details | `src/data/experience.js` |
| Projects | `src/data/projects.js` |
| Education | `src/data/education.js` |
| Colors and fonts | `src/index.css` (top of the file) |

## See your changes on your computer

Open the VS Code terminal (**Ctrl + `**) and run:

```
npm run dev
```

Open the link it shows (usually http://localhost:5173). The page refreshes by itself every time you save a file.
Press **Ctrl + C** in the terminal to stop it.

## Add job details

In `src/data/experience.js`, fill the `highlights` list with one sentence per bullet:

```js
highlights: [
  'Built a RAG service with FastAPI and pgvector that answers questions over 50k documents.',
  'Moved batch jobs to Azure Functions, cutting costs by 30%.',
],
```

## Add a project

1. Put a screenshot in `public/projects/` (for example `public/projects/my-app.png`). This is optional.
2. In `src/data/projects.js`, add a block inside the `[ ]`:

```js
export const projects = [
  {
    title: 'My App',
    description: 'One sentence about what it does.',
    tags: ['Python', 'FastAPI'],
    image: '/projects/my-app.png',
    link: 'https://my-app.com',
    code: 'https://github.com/Myworkshop-Dev/my-app',
  },
]
```

The **Projects** section and its menu link appear automatically once there is at least one project.

## Rules that prevent errors

- Keep text inside quotes: `'like this'`. If your text contains an apostrophe, write it as `\'`, for example `'I\'m'`.
- Put a comma `,` after each item in a list.
- If the page turns blank, the terminal shows which file and line has the mistake.

## Publish the update online

After the site is connected to GitHub and Vercel:

```
git add .
git commit -m "Update projects"
git push
```

The live site updates automatically about a minute later.
