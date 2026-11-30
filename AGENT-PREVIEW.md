# Agent integration preview (4.0.0)

US only; uses the same account and access token as Product IQ. No new permissions.
Select Pacvue Agent after signing in. Current product context is visible and can be turned off; the selected reporting date range is included only when the current page matches the authorized Insights product. Amazon Vendor/Seller is not inferred from Real Time/History. Walmart/Target context and non-US Agent endpoints have not been verified.

## Test checklist
- Sign in (existing session should be reused); Product Insights remains available.
- On any page, open Agent, ask a plain question, then a follow-up.
- Ask for read-only business data and verify numbers in the original product.
- On an Amazon PDP, check the context label and ask about this product; switch PDPs and inspect the context before sending.
- Turn context off; switch to a non-PDP; start a new chat; switch modules mid-response.
- Sign out and sign in as another authorized test account; confirm old conversation is cleared. Test token expiration and connectivity failure.
- Confirm no unsupported card triggers client-side business writes.

This is a POC, not a release. No history sync, persistent chat, stop-generation, action execution, charts, or auto-resend. Closing the side panel loses local conversation UI. A disconnected server turn may continue. Use read-only questions and authorized test accounts; this UI does not enforce a server-side read-only permission. WebSocket auth uses the observed query-token protocol: never share unredacted network screenshots or URLs. Server-side authorization, session ID exact-integer compatibility, and data correctness still require validation. The minimal Markdown renderer handles headings, bold, inline code, tables, lists and fenced code as text without executing HTML or links.

## Development
Switch to feature/agent and load the repository root as an unpacked extension. Run npm test with Node.js. Main remains the 3.4.1 baseline.

## 4.0.1 reconnect test
On a general webpage, send a harmless conversation-only reference code (do not ask to save it in long-term memory). After the reply completes, click **Disconnect (test)**. This closes the current socket without clearing the session ID or UI history. Ask for the reference code again; the next send opens a new WebSocket and sends only that question with the original session ID. No history is resent. The control is disabled during generation. This is not a side-panel persistence or server cancellation test.
