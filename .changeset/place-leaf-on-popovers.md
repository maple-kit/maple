---
"@maple-kit/core": patch
"@maple-kit/ui": patch
---

Comment on a popover. Tapping the comment modifier twice in a row now starts a
comment while focus is in a text field, so a popover with an autofocused search
box can be commented on; the first tap still only shows the hint, which now says
to tap again. An armed element or region pick also resolves its target at
`pointerdown` and keeps the press from the page, so the popover no longer
closes under the reviewer and the comment lands on the element they pressed
rather than the one beneath it.
