# How to update your portfolio

## The easy way: the hidden update board

1. Open your website (live or local).
2. Scroll to the bottom and click the **© 2026 Christian Ganzagan Pilo** text.
3. Type your password and press **Enter**. If the password is wrong, the box just closes.
4. Change anything in the tabs: **Profile, Skills, Experience, Projects, Education**.
   - Lists with commas: `Python, FastAPI, AWS`
   - "What you did" in Experience: one point per line
   - "About me": leave an empty line between paragraphs
5. Click **Check**. The board closes and the page shows your changes.

- **On the live site:** the change is saved to GitHub, and everyone sees it in about a minute.
- **On your computer (`npm run dev`):** the change is written to `src/data/content.json`.

The password is checked on the server and is never in the website code:
- live site: the `ADMIN_PASSWORD` setting in Vercel (Project → Settings → Environment Variables)
- your computer: the `.env.local` file (never uploaded)

## Editing the file by hand

All content lives in one file: **`src/data/content.json`**.

> ⚠️ If you used the update board on the live site, run `git pull` first, so your computer gets those changes before you edit.

Run `npm run dev` to preview at http://localhost:5173. The page refreshes when you save.

Then publish:

```
git add .
git commit -m "Update content"
git push
```

## Colors and fonts

At the top of `src/index.css`.

## Git note for this computer

Git's data for this project is kept in `D:\project\pilo-portfolio.git` (beside the project folder) because of a file-locking problem inside the project folder. **Don't delete that folder.** Git commands work normally.
