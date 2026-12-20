import { describe, expect, it } from "vitest";
import { BridgeController, type BridgeEvent } from "../src/bridge/mcpHandler.ts";
import { ANAZAO_BOARD_DECK } from "../src/demo/anazaoDeck.ts";

describe("MCP BridgeController", () => {
  it("handles initialize, sets agentConnected, and lists all 16 MCP tools", async () => {
    const bridge = new BridgeController();
    const events: BridgeEvent[] = [];
    const unsub = bridge.subscribe((ev) => events.push(ev));

    const initRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test" } },
    });
    expect(initRes?.result).toMatchObject({
      protocolVersion: "2024-11-05",
      serverInfo: { name: "openui-for-powerpoint" },
    });
    expect(bridge.isAgentConnected).toBe(true);
    expect(events[0].type).toBe("agent_connected");

    const listRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    });
    const tools = (listRes?.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      "get_openui_spec",
      "list_assets",
      "set_style",
      "apply_design_md",
      "read_presentation",
      "edit_slide_shapes",
      "wait_for_prompt",
      "get_pending_prompts",
      "reply_to_powerpoint",
      "ask_user_question",
      "render_deck",
      "render_versions",
      "approve_version",
      "patch_deck",
      "clear_deck",
      "get_deck_status",
      "inspect_slides_visually",
    ]);
    unsub();
  });

  it("supports read_presentation snapshot round-trip and edit_slide_shapes", async () => {
    const bridge = new BridgeController();
    const events: BridgeEvent[] = [];
    const unsub = bridge.subscribe((ev) => events.push(ev));

    const readPromise = bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 30,
      method: "tools/call",
      params: { name: "read_presentation", arguments: { timeoutSeconds: 5 } },
    });
    const snapReq = events.find((e) => e.type === "request_snapshot");
    expect(snapReq?.requestId).toBeTruthy();

    const ok = bridge.submitSnapshot(snapReq!.requestId!, {
      slideCount: 1,
      selectedSlideIndices: [0],
      selectedShapeIds: ["shape-1"],
      slides: [
        {
          index: 0,
          id: "slide-0",
          selected: true,
          shapes: [
            {
              id: "shape-1",
              name: "Title 1",
              type: "TextBox",
              left: 50,
              top: 40,
              width: 600,
              height: 60,
              text: "Legacy Human Slide",
              isOpenUI: false,
            },
          ],
        },
      ],
    });
    expect(ok).toBe(true);

    const readRes = await readPromise;
    const snapData = JSON.parse(
      (readRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(snapData.slideCount).toBe(1);
    expect(snapData.slides[0].shapes[0].text).toBe("Legacy Human Slide");

    const editRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 31,
      method: "tools/call",
      params: {
        name: "edit_slide_shapes",
        arguments: {
          slideIndex: 0,
          ops: [{ op: "update_text", shapeId: "shape-1", text: "Updated In Place" }],
        },
      },
    });
    const editData = JSON.parse(
      (editRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(editData.ok).toBe(true);
    expect(editData.opCount).toBe(1);
    expect(events.some((e) => e.type === "apply_edits" && e.slideIndex === 0)).toBe(true);

    unsub();
  });

  it("pipes workflow prompts, handles Grill-Me ask_user_question round-trips, and replies over SSE", async () => {
    const bridge = new BridgeController();
    const events: BridgeEvent[] = [];
    const unsub = bridge.subscribe((ev) => events.push(ev));

    // 1. Queued prompt with explore mode
    const queued = bridge.enqueuePrompt("Build a 3-slide GTM update", {
      slideCount: 0,
      mode: "explore",
      versionCount: 5,
    });
    const pendingRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "get_pending_prompts", arguments: {} },
    });
    const pendingPayload = JSON.parse(
      (pendingRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(pendingPayload.prompts.length).toBe(1);
    expect(pendingPayload.prompts[0].id).toBe(queued.id);
    expect(pendingPayload.prompts[0].mode).toBe("explore");
    expect(pendingPayload.prompts[0].versionCount).toBe(5);

    // 2. Long-polling wait_for_prompt
    const waitPromise = bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "wait_for_prompt", arguments: { timeoutSeconds: 5 } },
    });
    bridge.enqueuePrompt("Clarify investor deck", {
      mode: "grill",
      brief: { audience: "Board" },
    });
    const waitRes = await waitPromise;
    const waitPayload = JSON.parse(
      (waitRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(waitPayload.received).toBe(true);
    expect(waitPayload.mode).toBe("grill");
    expect(waitPayload.brief).toEqual({ audience: "Board" });

    // 3. ask_user_question + submitQuestionAnswer round-trip
    const qPromise = bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: {
        name: "ask_user_question",
        arguments: {
          question: "Preferred focus?",
          options: ["Unit economics", "Product roadmap"],
          stepLabel: "Clarification",
          timeoutSeconds: 5,
        },
      },
    });
    const qEvent = events.find((e) => e.type === "agent_question");
    expect(qEvent?.questionId).toBeTruthy();
    const matched = bridge.submitQuestionAnswer(qEvent!.questionId!, "Unit economics");
    expect(matched).toBe(true);
    const qRes = await qPromise;
    const qPayload = JSON.parse(
      (qRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(qPayload.answered).toBe(true);
    expect(qPayload.answer).toBe("Unit economics");

    // 4. Agent reply
    const replyRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: {
        name: "reply_to_powerpoint",
        arguments: { message: "Rendered tailored slides.", promptId: waitPayload.id },
      },
    });
    const replyPayload = JSON.parse(
      (replyRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(replyPayload.ok).toBe(true);
    expect(events.some((e) => e.type === "agent_reply")).toBe(true);

    unsub();
  });

  it("supports 10-style assets, render_versions (5 & 10), approve_version (single & mix-and-match), and patch_deck", async () => {
    const bridge = new BridgeController();
    const events: BridgeEvent[] = [];
    const unsub = bridge.subscribe((ev) => events.push(ev));

    const assetsRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { name: "list_assets", arguments: {} },
    });
    const assetsPayload = JSON.parse(
      (assetsRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(assetsPayload.stylePresets.length).toBe(24);
    expect(assetsPayload.palettes.length).toBeGreaterThanOrEqual(29);
    expect(assetsPayload.eras.length).toBe(12);
    expect(assetsPayload.explorePresets.five.length).toBe(5);
    expect(assetsPayload.explorePresets.ten.length).toBe(10);

    const verRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "render_versions",
        arguments: { openui: ANAZAO_BOARD_DECK, versionCount: 5 },
      },
    });
    const verPayload = JSON.parse(
      (verRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(verPayload.ok).toBe(true);
    expect(verPayload.versionCount).toBe(5);
    expect(verPayload.totalSlides).toBe(25);
    expect(verPayload.sections.length).toBe(5);

    const approveRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "approve_version",
        arguments: { versionId: verPayload.versions[1].versionId },
      },
    });
    const approvePayload = JSON.parse(
      (approveRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(approvePayload.ok).toBe(true);
    expect(approvePayload.keptSlides).toBe(5);
    expect(approvePayload.mode).toBe("single-version");

    const patchRes = await bridge.handleMcpRequest({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "patch_deck",
        arguments: {
          patch: 'btn5 = Callout("Approved via external MCP agent.", "Approved", "success")',
        },
      },
    });
    const patchPayload = JSON.parse(
      (patchRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(patchPayload.ok).toBe(true);
    expect(patchPayload.slideCount).toBe(5);

    unsub();
    expect(bridge.subscriberCount).toBe(0);
  });
});
