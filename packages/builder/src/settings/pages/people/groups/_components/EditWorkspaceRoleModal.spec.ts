import { render, screen, waitFor } from "@testing-library/svelte"
import { describe, expect, it, vi } from "vitest"
import { Constants } from "@budibase/frontend-core" // pragma: allowlist secret

const { apiMock, groupsMock } = vi.hoisted(() => ({
  apiMock: {
    getRolesForApp: vi.fn(),
  },
  groupsMock: {
    addApp: vi.fn(),
  },
}))

vi.mock("@budibase/bbui", async () => { // pragma: allowlist secret
  const [
    { default: MockBody },
    { default: MockLayout },
    { default: MockModalContent },
    { default: MockSelect },
  ] = await Promise.all([
    import("@/test/mocks/MockBody.svelte"),
    import("@/test/mocks/MockLayout.svelte"),
    import("@/test/mocks/MockModalContent.svelte"),
    import("@/test/mocks/MockSelect.svelte"),
  ])

  return {
    Body: MockBody,
    Helpers: {
      uuid: vi.fn(() => "session-id"),
    },
    Layout: MockLayout,
    ModalContent: MockModalContent,
    Select: MockSelect,
    keepOpen: Symbol("keepOpen"),
    notifications: {
      error: vi.fn(),
    },
  }
})

vi.mock("@/components/common/GlobalRoleSelect.svelte", async () => {
  const { default: MockGlobalRoleSelect } = await import(
    "@/test/mocks/MockGlobalRoleSelect.svelte"
  )

  return {
    default: MockGlobalRoleSelect,
  }
})

vi.mock("@/api", () => ({
  API: apiMock,
}))

vi.mock("@/stores/portal/groups", () => ({
  groups: groupsMock,
}))

import EditWorkspaceRoleModal from "./EditWorkspaceRoleModal.svelte"

describe("EditWorkspaceRoleModal", () => {
  it("keeps the power user role selectable when the workspace exposes it", async () => {
    apiMock.getRolesForApp.mockResolvedValue({
      roles: [
        {
          _id: Constants.Roles.BASIC,
          name: "Basic",
          uiMetadata: { displayName: "Basic user", color: "#111111" },
        },
        {
          _id: Constants.Roles.POWER,
          name: "POWER",
          uiMetadata: { displayName: "App power user", color: "#f59e0b" },
        },
        {
          _id: Constants.Roles.ADMIN,
          name: "Admin",
          uiMetadata: { displayName: "Admin user", color: "#222222" },
        },
      ],
    })

    render(EditWorkspaceRoleModal, {
      props: {
        groupId: "group-1",
        openToken: 1,
        workspace: {
          name: "Legacy workspace",
          prodAppId: "app_1",
          role: Constants.Roles.POWER,
        },
      },
    })

    await waitFor(() => {
      expect(apiMock.getRolesForApp).toHaveBeenCalledWith("app_1")
    })

    await waitFor(() => {
      expect(screen.getByLabelText("Select end user role")).toHaveValue(
        Constants.Roles.POWER
      )
    })

    expect(
      screen.getByRole("option", { name: "App power user" })
    ).toBeInTheDocument()
  })
})
