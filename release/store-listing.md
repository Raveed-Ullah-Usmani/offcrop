# Offcrop for Instagram

## Short description

Bring Instagram app features to the web. Offcrop starts with photo post music and shared chat media, with more features planned.

## Store description

Offcrop brings features from the Instagram mobile app to your desktop browser, starting with features that are missing or limited on Instagram Web.

- **Hear the music on photo posts.** Offcrop plays the attached track on supported photos and carousels. Use the speaker button to pause or resume. Your browser may require a click before playing sound.
- **Find media shared in chats.** Open a conversation's **Details** to browse photos, videos, posts, Reels, and links in one place. Offcrop starts looking for attachments when you enter a chat. Older results can take time to appear.

More app features will be added in future updates.

Offcrop uses your existing Instagram sign-in to retrieve tracks and chat media. Recent gallery links, thumbnails, and the position reached in chat history are cached in your browser. Offcrop has no analytics or developer-operated backend.

Offcrop is an independent browser extension. Instagram is a product of Meta.

Goes without saying, but this whole thing was vibe-coded 😛

## Chrome Privacy tab

**Single purpose**

Bring Instagram's media features to the desktop web experience so users can hear music attached to posts and find media shared in their conversations.

**Storage justification**

Local extension storage keeps a per-account, per-conversation index of media and link URLs, thumbnail URLs, and the position reached in chat history. Reusing the index reduces repeat history requests. The extension does not use synced storage.

**Instagram site access justification**

The extension runs on Instagram to attach the speaker control to photo posts, add a shared-media gallery to chat Details, and make requests through the user's existing Instagram session. Media is loaded from Instagram and its delivery networks.

**Data handled**

Select **Authentication information**, **Personally identifiable information**, **Personal communications**, **Website content**, and **Web history** if those labels appear in the dashboard. The extension uses Instagram session and account identifiers, current Instagram post or conversation identifiers, and message data needed to identify shared media. It retains only gallery metadata, URLs and position locally. The extension does not track browsing on other sites.

The extension executes packaged JavaScript. Instagram responses provide data and media URLs. There is no remotely hosted extension code. Use the public HTTPS location of `privacy.html` in the privacy-policy field.

## Reviewer notes

Desktop browser extension for a signed-in Instagram session. A test account should have access to one photo or carousel with an attached track and a sample conversation with a permanent photo or ordinary video attachment.

1. Open the post. Click the speaker button if autoplay is blocked. Verify music plays, pauses, and resumes. On a post labeled **Suggested for you**, the label and the track credit scroll upward through the same line beneath the author. If Instagram also shows a location, it gets its own turn.
2. Open the sample conversation. Click its information button to open **Details**. Find **Photos & videos**, select a thumbnail, and return using the gallery's back button.
3. Switch to **Posts & Reels** and **Links** when the sample chat contains those items. Scroll the gallery to request older items. Offcrop leaves the conversation's own scroll position in place.
4. Reload and reopen the conversation. Gallery metadata can be reused from the browser's local cache. Instagram may expire signed media URLs. Disappearing attachments are excluded.

The extension reads Instagram session metadata to make read requests back to Instagram. Chat data is processed in the browser. It keeps no local gallery cache in private browsing and has no developer endpoint. The screenshots use illustrative sample posts and conversations.
