import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "../../../tests/test-utils";
import appearance from "@/components/data-display/TimelineItemAppearance.module.css";
import { UnifiedTimeline } from "@/components/timeline/UnifiedTimeline";
import type { AlertRead } from "@/types/generated/models/AlertRead";
import type { AlertStatus } from "@/types/generated/models/AlertStatus";
import type { CaseReadWithAlerts } from "@/types/generated/models/CaseReadWithAlerts";

const resolveLinkTemplatesMock = vi.hoisted(() => vi.fn());
const usePresenceMock = vi.hoisted(() => vi.fn<() => string[]>());

vi.mock("@/contexts/WebSocketContext", () => ({
  usePresence: usePresenceMock,
}));

vi.mock("@/types/generated/services/LinkTemplatesService", () => ({
  LinkTemplatesService: {
    resolveLinkTemplatesApiV1LinkTemplatesResolvePost: resolveLinkTemplatesMock,
  },
}));

beforeEach(() => {
  resolveLinkTemplatesMock.mockResolvedValue([]);
  usePresenceMock.mockReturnValue([]);
});

afterEach(() => {
  resolveLinkTemplatesMock.mockReset();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const baseAlert: AlertRead = {
  title: "Malware Signature Match",
  description: "Privileged user account exhibiting unusual behavior patterns.",
  priority: "EXTREME",
  source: "Threat Intelligence",
  id: 41,
  status: "IN_PROGRESS",
  assignee: null,
  triaged_at: null,
  triage_notes: null,
  case_id: null,
  linked_at: null,
  created_at: "2026-06-08T13:47:10+10:00",
  updated_at: "2026-06-08T22:10:10+10:00",
  timeline_items: null,
  tags: ["tmi_dummy_data", "apt"],
  triage_recommendation: null,
  human_id: "ALT-0000041",
};

const caseWithStagedTasks: CaseReadWithAlerts = {
  title: "Cryptocurrency Mining Malware Detection",
  description: "Case with staged response tasks.",
  priority: "HIGH",
  tags: [],
  id: 9,
  status: "IN_PROGRESS",
  assignee: "tidemark_ai",
  created_by: "admin",
  created_at: "2026-06-08T13:47:10+10:00",
  updated_at: "2026-06-08T22:10:10+10:00",
  closed_at: null,
  alerts: [],
  human_id: "CAS-0000009",
  timeline_items: {
    task_1: {
      id: "task_1",
      type: "task",
      task_id: 1,
      task_human_id: "TSK-0000001",
      title: "Collect endpoint evidence",
      description: "Collect endpoint evidence",
      status: "TODO",
      priority: "HIGH",
      assignee: "tidemark_ai",
      created_at: "2026-06-08T13:47:10+10:00",
      timestamp: "2026-06-08T13:47:10+10:00",
      created_by: "admin",
      picerl_stage: "Preparation",
      due_date: null,
      tags: [],
    },
  },
};

function persistSwimlaneViewForStagedCase() {
  window.localStorage.setItem(
    `intercept.timeline-view.case.${caseWithStagedTasks.id}`,
    "swimlane",
  );
}

function renderAlertTimeline(status: AlertStatus) {
  return renderWithProviders(
    <UnifiedTimeline
      entityDetail={{ ...baseAlert, status }}
      entityType="alert"
      selectedEntityId={baseAlert.id}
      currentUser="admin"
      isLoading={false}
      error={null}
      users={[]}
      usersLoading={false}
      mode="editable"
      onRequestTriage={vi.fn()}
      isTriageEnabled
    />,
  );
}

describe("UnifiedTimeline", () => {
  it("defaults to Full and remembers the detail button choice for the selected entity", async () => {
    const user = userEvent.setup();
    const renderTimeline = (entity: AlertRead) => (
      <UnifiedTimeline
        entityDetail={entity}
        entityType="alert"
        selectedEntityId={entity.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="readonly"
      />
    );
    const alert = {
      ...baseAlert,
      timeline_items: {
        coverage: {
          id: 'coverage', type: 'note' as const, description: 'Timeline detail fixture',
          timestamp: '2026-01-02T00:00:00Z', created_at: '2026-01-03T00:00:00Z',
        },
        earlierEvent: {
          id: 'earlier', type: 'note' as const, description: 'Earlier event',
          timestamp: '2026-01-01T00:00:00Z', created_at: '2026-01-04T00:00:00Z',
        },
      },
    };
    const { rerender } = renderWithProviders(renderTimeline(alert));
    const detail = within(screen.getByRole('group', { name: 'Timeline detail' }));
    const row = detail.getByRole('radio', { name: 'Row' });
    const compact = detail.getByRole('radio', { name: 'Compact' });
    const full = detail.getByRole('radio', { name: 'Full' });
    expect(full).toBeChecked();
    await user.click(compact);
    expect(compact).toBeChecked();
    row.focus();
    await user.keyboard(' ');
    expect(row).toBeChecked();
    const list = screen.getByRole('list', { name: 'Timeline items' });
    expect(list).toHaveAttribute('data-detail', 'row');
    const itemIds = () => within(list).getAllByRole('listitem').map(item => item.id);
    expect(itemIds()).toEqual(['timeline-item-earlier', 'timeline-item-coverage']);
    await user.click(screen.getByRole('button', { name: 'Sort Oldest first' }));
    await user.click(screen.getByRole('menuitem', { name: 'Oldest recorded first' }));
    expect(itemIds()).toEqual(['timeline-item-coverage', 'timeline-item-earlier']);

    rerender(renderTimeline({ ...alert, id: 42 }));
    expect(full).toBeChecked();
    expect(screen.getByRole('list', { name: 'Timeline items' })).toHaveAttribute('data-detail', 'full');
    rerender(renderTimeline(alert));
    expect(row).toBeChecked();
  });

  it("keeps identical items independent in every density", async () => {
    const user = userEvent.setup();
    const first = {
      id: 'first', type: 'note' as const, description: 'Matching evidence',
      timestamp: '2026-01-02T00:00:00Z', created_at: '2026-01-02T00:00:00Z',
    };
    const second = { ...first, id: 'second', created_at: '2026-01-02T00:00:00.400Z' };
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={{ ...baseAlert, timeline_items: { first, second } }}
        entityType="alert"
        selectedEntityId={baseAlert.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="readonly"
      />,
    );
    const detail = within(screen.getByRole('group', { name: 'Timeline detail' }));
    for (const name of ['Full', 'Row', 'Compact']) {
      await user.click(detail.getByRole('radio', { name }));
      const list = screen.getByRole('list', { name: 'Timeline items' });
      expect(list).toHaveAttribute('data-detail', name.toLowerCase());
      expect(within(list).getAllByRole('listitem').map(item => item.id)).toEqual(['timeline-item-first', 'timeline-item-second']);
    }
  });

  it("shows other viewers as named initials before the assignment button", () => {
    usePresenceMock.mockReturnValue([
      "observer", "Admin", "Analyst", "Analyst", "glenn.bolton@tidemarksecurity.com",
    ]);
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={baseAlert}
        entityType="alert"
        selectedEntityId={baseAlert.id}
        currentUser="Observer"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        onAssignToMe={vi.fn()}
      />,
    );

    const viewers = screen.getByRole("group", { name: "Other viewers" });
    const avatars = within(viewers).getAllByRole("img");
    expect(avatars.map((avatar) => avatar.textContent)).toEqual(["A", "A", "GB"]);
    expect(avatars.map((avatar) => avatar.getAttribute("aria-label"))).toEqual([
      "Admin", "Analyst", "glenn.bolton@tidemarksecurity.com",
    ]);
    const assignment = within(screen.getByTitle("Assignee: Unassigned")).getByRole("button");
    expect(viewers.compareDocumentPosition(assignment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/viewing this alert/)).not.toBeInTheDocument();
  });

  it.each([
    { type: "case", entity: caseWithStagedTasks, action: null },
    { type: "alert", entity: { ...baseAlert, case_id: 9 }, action: "Open Linked Case" },
    { type: "task", entity: {
      id: 1, human_id: "TSK-0000001", title: "Review report", description: "Read the findings.",
      status: "TODO", created_at: baseAlert.created_at, updated_at: baseAlert.updated_at,
      case_id: 9, created_by: "admin",
    }, action: "Open Parent Case" },
  ] as const)("shows full $type metadata automatically in Full and on demand in Compact", async ({ type, entity, action }) => {
    const user = userEvent.setup();
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={entity}
        entityType={type}
        selectedEntityId={entity.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        onUpdateTags={vi.fn()}
      />,
    );
    const panel = within(screen.getByLabelText(`${type} timeline content`));
    expect(panel.getByRole("heading", { name: entity.title })).toBeVisible();
    expect(panel.queryByRole("button", { name: /^(Expand|Collapse) .* details$/ })).not.toBeInTheDocument();
    const density = within(screen.getByRole("group", { name: "Timeline detail" }));
    await user.click(density.getByRole("radio", { name: "Compact" }));
    const toggle = panel.getByRole("button", { name: `Expand ${type} details` });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel.getByRole("region", { name: "Description" })).toHaveTextContent(entity.description!);
    expect(panel.getByRole("heading", { name: "Description" })).toBeVisible();
    expect(panel.queryByRole("heading", { name: entity.title })).not.toBeInTheDocument();
    if (action) expect(panel.getByRole("button", { name: new RegExp(action) })).toBeVisible();
    const timestamps = panel.getByRole("button", { name: `Show ${type} timestamps` });
    const updated = new Date(entity.updated_at!);
    expect(timestamps).toHaveTextContent(updated.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }));
    expect(timestamps).toHaveTextContent(updated.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }));
    await user.click(timestamps);
    const popover = screen.getByRole("dialog", { name: /timestamps/ });
    expect(popover).toHaveTextContent(/Updated:.*\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(popover).toHaveTextContent("Created:");
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel.getByRole("heading", { name: entity.title })).toBeVisible();
    expect(panel.getByLabelText("Tags")).toBeVisible();
    await user.click(panel.getByRole("button", { name: `Collapse ${type} details` }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel.getByRole("group", { name: "Tags" })).toBeVisible();
  });

  it.each(["embed", "before", "after"] as const)("adapts minimised AI triage to timeline density (%s)", async (triage) => {
    const user = userEvent.setup();
    const alert: AlertRead = {
      ...baseAlert,
      triage_recommendation: {
        id: 1, alert_id: baseAlert.id, created_at: baseAlert.created_at, created_by: "ai",
        status: "PENDING", disposition: "NEEDS_INVESTIGATION", confidence: 0.43,
        request_escalate_to_case: true, recommended_actions: ["Review DNS logs"],
      },
    };
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={alert} entityType="alert" selectedEntityId={alert.id}
        currentUser="admin" isLoading={false} error={null} users={[]} usersLoading={false}
        alertDetailLayout={{ triage, context: "embed" }}
        onAcceptTriageRecommendation={vi.fn()} onRejectTriageRecommendation={vi.fn()}
      />,
    );
    const density = within(screen.getByRole("group", { name: "Timeline detail" }));
    for (const mode of ["Row", "Compact", "Full"]) {
      await user.click(density.getByRole("radio", { name: mode }));
      const card = screen.getByRole("region", { name: "AI Triage Recommendation" });
      const panel = within(card);
      const header = within(card.querySelector("header")!);
      expect(card).toHaveAttribute("data-density", mode.toLowerCase());
      expect(panel.getByText("43%")).toBeVisible();
      expect(panel.getByRole("button", { name: "Accept Recommendation" })).toBeEnabled();
      expect(header.queryByText("Investigate alert") !== null).toBe(mode === "Row");
      await user.click(panel.getByRole("button", { name: "Expand triage recommendation" }));
      expect(panel.getByRole("group", { name: "Triage details" })).toBeVisible();
      await user.click(panel.getByRole("button", { name: "Collapse triage recommendation" }));
      expect(card).toHaveAttribute("data-density", mode.toLowerCase());
      if (mode !== "Full") {
        const toggle = screen.getByRole("button", { name: "Expand alert details" });
        await user.click(toggle);
        const title = screen.getByRole("heading", { name: alert.title });
        expect(title.parentElement).toContainElement(toggle);
        expect(toggle).toHaveFocus();
        expect(screen.getByRole("region", { name: "AI Triage Recommendation" })).toHaveAttribute("data-density", "full");
        await user.click(toggle);
        expect(screen.getByRole("region", { name: "AI Triage Recommendation" })).toHaveAttribute("data-density", mode.toLowerCase());
      }
    }
  });

  it("shows a truncatable title beneath the header ID and the full title in expanded metadata", async () => {
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={baseAlert}
        entityType="alert"
        selectedEntityId={baseAlert.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        onAssignToMe={vi.fn()}
      />,
    );

    const content = screen.getByLabelText("alert timeline content");
    const headerId = screen.getByRole("heading", { level: 1, name: baseAlert.human_id });
    await userEvent.click(within(screen.getByRole("group", { name: "Timeline detail" })).getByRole("radio", { name: "Row" }));
    expect(headerId).toBeVisible();
    const identity = headerId.parentElement!;
    expect(within(identity).getByRole("img", { name: "Status: In Progress" })).toBeVisible();
    expect(within(identity).getByRole("img", { name: "Priority: Extreme" })).toBeVisible();
    expect(identity.nextElementSibling).toHaveTextContent(baseAlert.title);
    expect(identity.nextElementSibling).toHaveClass("truncate");
    expect(within(content).queryByText("In Progress")).not.toBeInTheDocument();
    expect(within(content).queryByText("Extreme (Priority 0)")).not.toBeInTheDocument();
    expect(within(content).queryByText(baseAlert.human_id)).not.toBeInTheDocument();
    await userEvent.click(within(content).getByRole("button", { name: "Expand alert details" }));
    expect(within(content).getByRole("heading", { name: baseAlert.title })).toBeVisible();
    expect(within(content).getByText("Status")).toBeVisible();
    expect(within(content).getByText("Priority")).toBeVisible();
    expect(within(content).getByText("Unassigned")).toBeVisible();
    expect(within(content).queryByRole("button", { name: /assign/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\bUnassigned$/ })).toBeVisible();
  });

  it("resolves parent entity header links with the entity surface and core case context", async () => {
    resolveLinkTemplatesMock.mockResolvedValue([
      {
        id: 99,
        visibility: "PUBLIC",
        template_id: "case-console",
        name: "Case Console",
        icon_name: "Link2",
        tooltip: "Open CAS-0000009",
        url: "https://console.example/cases/CAS-0000009",
        display_order: 1,
      },
    ]);

    renderWithProviders(
      <UnifiedTimeline
        entityDetail={caseWithStagedTasks}
        entityType="case"
        selectedEntityId={caseWithStagedTasks.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
      />,
    );

    await waitFor(() =>
      expect(resolveLinkTemplatesMock).toHaveBeenCalledWith({
        requestBody: {
          surface: "entity",
          entity_type: "case",
          item: expect.objectContaining({
            surface: "entity",
            entity_type: "case",
            id: caseWithStagedTasks.id,
            entity_id: caseWithStagedTasks.id,
            human_id: caseWithStagedTasks.human_id,
            title: caseWithStagedTasks.title,
            status: caseWithStagedTasks.status,
            priority: caseWithStagedTasks.priority,
            assignee: caseWithStagedTasks.assignee,
            tags: caseWithStagedTasks.tags,
            created_at: caseWithStagedTasks.created_at,
            updated_at: caseWithStagedTasks.updated_at,
          }),
        },
      }),
    );
    expect(await screen.findByRole("button", { name: "Open CAS-0000009" })).toBeInTheDocument();
  });

  it("shows the AI triage request card for open alerts without a recommendation", () => {
    renderAlertTimeline("IN_PROGRESS");

    const triage = screen.getByRole("region", { name: "AI Triage Available" });
    expect(within(triage).getByRole("button", { name: "Start" })).toBeInTheDocument();
  });

  it("embeds triage, analyst context, and the full description after the alert tags", async () => {
    const description = [
      "## Evidence",
      "",
      "```text",
      ...Array.from({ length: 20 }, (_, index) => `event-${index + 1}`),
      "```",
    ].join("\n");
    renderWithProviders(
      <UnifiedTimeline
        entityDetail={{
          ...baseAlert,
          description,
          context: {
            total_count: 1,
            omitted_count: 0,
            items: [
              {
                id: 101,
                criteria: [],
                body: "Global alert context.",
                author: "admin",
                expires_at: "2026-07-01T00:00:00Z",
              },
            ],
          },
        }}
        entityType="alert"
        selectedEntityId={baseAlert.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
        onRequestTriage={vi.fn()}
        isTriageEnabled
      />,
    );

    expect(screen.getByRole("region", { name: "AI Triage Available" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Analyst Context" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^(Expand|Collapse) alert details$/ })).not.toBeInTheDocument();
    const metadataCard = screen.getByRole("heading", { name: baseAlert.title, level: 2 }).parentElement!;
    const tags = within(metadataCard).getByLabelText("Tags");
    const triageCard = within(metadataCard).getByRole("region", { name: "AI Triage Available" });
    const contextCard = within(metadataCard).getByRole("region", { name: "Analyst Context" });
    const descriptionSection = within(metadataCard).getByRole("region", { name: "Description" });

    expect(tags.compareDocumentPosition(triageCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(triageCard.compareDocumentPosition(contextCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(contextCard.compareDocumentPosition(descriptionSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(descriptionSection).getByText("event-20")).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Evidence" })).toHaveLength(1);
  });

  it("does not show the AI triage request card for closed alerts without a recommendation", () => {
    renderAlertTimeline("CLOSED_TP");

    expect(screen.queryByRole("region", { name: "AI Triage Available" })).not.toBeInTheDocument();
  });

  it("keeps normal center scrolling while bounding the swimlane section height", async () => {
    persistSwimlaneViewForStagedCase();

    renderWithProviders(
      <UnifiedTimeline
        entityDetail={caseWithStagedTasks}
        entityType="case"
        selectedEntityId={caseWithStagedTasks.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
      />,
    );

    const scrollContainer = screen.getByLabelText("case timeline content");
    const swimlaneContainer = await screen.findByLabelText("PICERL swimlane");

    expect(scrollContainer).toHaveClass("overflow-auto");
    expect(scrollContainer).not.toHaveClass("overflow-hidden");
    expect(swimlaneContainer).toHaveClass("h-full");
    expect(swimlaneContainer).not.toHaveClass("overflow-hidden");
  });

  it("uses the PICERL carousel when swimlane space is constrained", async () => {
    persistSwimlaneViewForStagedCase();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      width: 720,
      height: 600,
      top: 0,
      right: 720,
      bottom: 600,
      left: 0,
      toJSON: () => ({}),
    });

    renderWithProviders(
      <UnifiedTimeline
        entityDetail={caseWithStagedTasks}
        entityType="case"
        selectedEntityId={caseWithStagedTasks.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
      />,
    );

    expect(await screen.findByRole("button", { name: /previous PICERL lane/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next PICERL lane/i })).toBeInTheDocument();
    expect(screen.getByLabelText("PICERL swimlane")).toHaveClass("h-full");
    expect(screen.getByLabelText("PICERL swimlane")).not.toHaveClass("overflow-hidden");
  });

  it("shows zero counts for empty PICERL swimlane lanes", async () => {
    persistSwimlaneViewForStagedCase();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      width: 1400,
      height: 600,
      top: 0,
      right: 1400,
      bottom: 600,
      left: 0,
      toJSON: () => ({}),
    });

    renderWithProviders(
      <UnifiedTimeline
        entityDetail={caseWithStagedTasks}
        entityType="case"
        selectedEntityId={caseWithStagedTasks.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
      />,
    );

    expect(await screen.findByRole("button", { name: /0\. preparation\s+1/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1\. identification\s+0/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2\. containment\s+0/i })).toBeInTheDocument();
  });

  it("uses one marked Compact card and keeps editing separate from navigation and metadata", async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    persistSwimlaneViewForStagedCase();
    const highlightedCase = {
      ...caseWithStagedTasks,
      timeline_items: {
        task_1: {
          ...caseWithStagedTasks.timeline_items!.task_1,
          highlighted: true,
        },
      },
    };

    renderWithProviders(
      <UnifiedTimeline
        entityDetail={highlightedCase}
        onEditLinkedTask={edit}
        entityType="case"
        selectedEntityId={highlightedCase.id}
        currentUser="admin"
        isLoading={false}
        error={null}
        users={[]}
        usersLoading={false}
        mode="editable"
      />,
    );

    const card = await within(await screen.findByLabelText("PICERL swimlane")).findByRole("article", { name: "Task" });
    expect(card).toHaveAttribute("data-size", "compact");
    expect(card.parentElement).toHaveClass(appearance.highlighted);
    expect(card).not.toHaveAttribute("data-accent");
    expect(card.closest("button")).toBeNull();
    const title = within(card).getByText("Collect endpoint evidence");
    expect(within(card).getByRole("link", { name: "Open task TSK-0000001" })).toHaveAttribute("href", "/tasks/TSK-0000001");
    await user.click(within(card).getByRole("button", { name: "Show item metadata" }));
    expect(edit).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await user.click(title);
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: 1, picerl_stage: "Preparation", description: "Collect endpoint evidence" }));
    await user.click(within(card).getByRole("button", { name: "Edit task TSK-0000001" }));
    expect(edit).toHaveBeenCalledTimes(2);
  });
});
