# Chrome Web Store listing (English)

Applies to version 1.0.0 (after the BYOK engine migration). Paste each section into the matching field of the Developer Dashboard.

## Name

Right-Click Summary for YouTube

## Summary (max 132 characters)

Right-click a YouTube video to read a short AI summary in a small popup. Works with your own free Gemini API key.

## Description

Decide whether a video is worth watching — without opening it.

Right-click any video on YouTube and choose "Summarize". A small popup appears next to your cursor with a three-line summary, and you can expand it for more detail.

**Features**
- Works on video thumbnails, on the video you are watching, and in the player's own right-click menu
- Three key points first, details on demand
- Summaries are cached on your device, so the same video opens instantly next time
- Choose the summary language: English or Japanese
- Requests run one at a time; extra requests wait in line

**You need a free Gemini API key**
This extension uses Google's Gemini API with your own key (no credit card needed):
1. Open Google AI Studio (https://aistudio.google.com/apikey) and sign in with your Google account
2. Create an API key
3. Paste it on the extension's options page and press "Test"

**Privacy**
Your API key and summaries stay on your device. The extension talks only to Google's Gemini API and never to the developer's servers. On Gemini's free tier, Google may use submitted content to improve its products — see the privacy policy.

Privacy policy: https://github.com/obataka/workspace/blob/main/youtube-summary-ext/PRIVACY.md

## Single purpose

Show a short AI summary of a YouTube video that the user right-clicks, using the user's own Gemini API key.

## Permission justifications

| Permission | Why it is needed |
| :--- | :--- |
| `contextMenus` | Adds the "Summarize" item to the right-click menu on YouTube video links and pages |
| `storage` | Saves the user's API key, summary language, and cached summaries on the device |
| Host: `https://www.youtube.com/*` | Runs the content script that shows the summary popup and adds the item to the player menu |
| Host: `https://generativelanguage.googleapis.com/*` | Calls the Gemini API with the user's key to create the summary |

## Data usage (privacy practices tab)

- Collected: none by the developer. The video URL is sent to Google's Gemini API only to create the summary the user asked for.
- Not sold, not used for unrelated purposes, not used for creditworthiness.
- Remote code: not used.

## Category / language

- Category: Productivity
- Languages: English (default), Japanese
