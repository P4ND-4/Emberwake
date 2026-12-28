# Emberwake

A third-person 3D Souls-like set in a rainy castle town. You are a lantern warden whose blade wakes in stages.

## Play
Open `index.html` in a desktop browser. Works with a PS5 DualSense (USB or Bluetooth; press any button once) or keyboard and mouse. Needs internet to load three.js. Controls are listed under the game.

## Systems
- **Souls loop:** stamina combat, telegraphed attacks, dodge i-frames, parry and riposte, poise, flasks, lantern rest (enemies return), dropped embers you can reclaim once.
- **Resonance:** hits and parries fill it. At 50, press R for Kindled; at 100, Unbound (more damage and reach, longer dodge, slows nearby foes). Running out of Unbound leaves you exhausted.
- **Blades:** Ash burns, Rime slows, Squall throws longer waves. Swap at the lantern.
- **Tells:** a yellow ring can be parried; a red ring must be dodged.

## Put it on GitHub
1. Install Git from https://git-scm.com and create a GitHub account.
2. On GitHub, choose **New repository**, name it `emberwake`, and leave "Add a README" unticked.
3. Unzip the project, open a terminal in the `emberwake` folder, then run (use your own details):

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git init
git add .
git commit -m "First playable version"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/emberwake.git
git push -u origin main
```

If asked to sign in, use the browser window. If it asks for a password in the terminal, paste a personal access token, not your account password.

**No terminal?** On the empty repository page, click "uploading an existing file", drag the files in and commit.

### Play it online (GitHub Pages)
Repository **Settings > Pages > Deploy from a branch > main, / (root) > Save**. After a few minutes it appears at `https://YOUR-USERNAME.github.io/emberwake/`. Free accounts need a public repository for this.

### Save later changes
```bash
git add .
git commit -m "Describe your change"
git push
```
