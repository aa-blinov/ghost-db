# Screenshots

Images referenced from the README live in this folder, one file per screen, named after what they show (`main.png` for the branch tape). They are captured from the running application (dev server or production build, it does not matter which) at a desktop viewport, and replaced when the interface changes enough that the old picture would mislead.

At the time of writing the folder holds the initial capture of the seeded tape: ready branches with lifetimes, one expiring soon, and one already deleted. When a screen changes, recapture it rather than editing the old image: a screenshot that shows a control the product no longer has is worse than none, because the README is the first thing a new visitor believes about the interface.

To recapture: run `npm run dev`, open the page at a desktop width with the seeded tape loaded, and save the viewport image here under the same name the README references. Keep files reasonably small; if a capture grows past comfortable repository size, prefer a tighter crop of the relevant panel over a full-window shot.
