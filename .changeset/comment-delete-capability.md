---
"@maple-kit/core": minor
---

Store connectors gain an optional `remove(id)`, so a published comment can be deleted. The memory, file and GitHub stores implement it (GitHub edits the ledger in place, so nobody is notified), the shared contract suite checks it, and `CommentStore.remove` resolves `false` where a connector cannot. The route adds `DELETE /comments/{id}?branch=`, allowed only to the comment's author (or, with no identity connector, the guest), and `GET /me` reports `removal`. The client gains `removeComment`, `commentAsMarkdown`, `canRemove` and the `exportComment` export, and a `solo` prop that defaults on when `NODE_ENV` is `development`. `store` capability reports now include `remove`; `FailedCall` gains `"remove"`.
