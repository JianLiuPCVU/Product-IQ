# Agent integration preview (4.0.4)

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

This is a POC, not a release. No history sync with the business platform, server-confirmed cancellation, action execution, or auto-resend. A disconnected server turn may continue. Use read-only questions and authorized test accounts; this UI does not enforce a server-side read-only permission. WebSocket auth uses the observed query-token protocol: never share unredacted network screenshots or URLs. Server-side authorization, session ID exact-integer compatibility, and data correctness still require validation. The minimal Markdown renderer handles headings, bold, inline code, tables, lists and fenced code as text without executing HTML or links.

## Development
Switch to feature/agent and load the repository root as an unpacked extension. Run npm test with Node.js. Main remains the 3.4.1 baseline.

## 4.0.1 reconnect test
On a general webpage, send a harmless conversation-only reference code (do not ask to save it in long-term memory). After the reply completes, click **Disconnect (test)**. This closes the current socket without clearing the session ID or UI history. Ask for the reference code again; the next send opens a new WebSocket and sends only that question with the original session ID. No history is resent. The control is disabled during generation. This is not a side-panel persistence or server cancellation test.

## 4.0.2 local history and restore
The temporary Disconnect button is replaced by History. After a completed answer, close the side panel and reopen it: the active saved conversation should reopen automatically. Send a follow-up with no context to confirm the original SessionId resumes. New chat retains the old record in History; select it to continue. History is stored only in chrome.storage.local, scoped to US + server userId + clientId. If either ID is unavailable, chat works without persistent history. Titles derive from the first question. Only question, context label, final answer and status are stored; progress steps are not persisted. Pending turns are recorded before send and restored as interrupted if the panel closes before completion; no automatic resend. This is local plaintext storage, not an encrypted vault or cross-device sync. Storage quota errors are surfaced; no silent eviction. Multiple simultaneous panels editing the same chat are not supported in this preview. History is retained on sign-out but hidden from other accounts; account isolation and server retention must be tested. Do not use sensitive production data until local retention and security policies are agreed. The 4.0.1 test button has been removed.

## 4.0.3 stop receiving and protocol diagnostics
After a message is sent, Send becomes Stop. Stop detaches handlers, closes the current WebSocket, keeps the partial text, and saves the local turn as stopped (when history is available). It does not send a cancellation message. The next user message reconnects using the same SessionId without resending the prior turn. Server-side cancellation, costs, and possible overlap with the interrupted turn remain unknown. Use harmless read-only test prompts.

Debug is opt-in per chat: open Debug, enable Capture incoming messages, and send a question. Ordinary text fragment contents are omitted by default; enable Include answer text fragments only when needed. Incoming JSON is shown with best-effort credential redaction; special fields and types remain visible. No outbound prompts, request headers, socket URLs, or raw credentials are intentionally recorded. Logs can contain customer and business data, so review and redact before sharing. Logs are in memory only, bounded by entry count and character count, cleared by New chat, history switch, account change, or panel destruction. Copy log or select the text manually. Unsupported cards remain non-executable. This is a temporary preview tool.

## 4.0.4 declarative report preview
Handles the observed text report_plan and report_data_id messages. await_input is a normal waiting state; reply in natural language to confirm or revise the plan (no automatic confirmation). The report ID triggers POST api/agent/GetDataById with type custom_card, using the current authorized account. Report definitions are decoded from Data and rendered as safe text, SVG and tables: line, column (bar alias), pie and table, shared data_block_N mapping, one or two Y axes, currency/count/ratio/percent formats, summary and chart insight. No remote HTML or script execution. Only the report ID is persisted with chat history; reopened reports use Load report to fetch again. Old 4.0.3 turns lack report IDs and require regeneration. Report access/retention is controlled by the server; data accuracy is not independently validated. Preview bounds: 20 charts, 30 blocks, 200 plot rows, 60 pie slices, 40 table columns, first 200 table rows; unsupported configurations show a message and data table where possible. Axis tick/layout choices are local approximations, not a complete reproduction of the original product renderer. No chart-reference follow-ups or business action cards in this version.
