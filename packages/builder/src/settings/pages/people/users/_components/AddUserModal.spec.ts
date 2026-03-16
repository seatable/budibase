import { fireEvent, render, screen, waitFor } from "@testing-library/svelte"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Constants } from "@budibase/frontend-core" // pragma: allowlist secret

const {
  adminStore,
  groupsStore,
  licensing,
  organisationStore,
  rolesStore,
} = vi.hoisted(() => {
  const createStore = <T>(initialValue: T) => {
    let value = initialValue
    const subscribers = new Set<(value: T) => void>()

    return {
      subscribe(callback: (value: T) => void) {
        callback(value)
        subscribers.add(callback)
        return () => subscribers.delete(callback)
      },
      set(nextValue: T) {
        value = nextValue
        subscribers.forEach(callback => callback(value))
      },
    }
  }

  const licensingStore = createStore({
    userCount: 0,
    userLimit: 10,
    license: {
      plan: {
        type: "team",
      },
    },
  })

  return {
    adminStore: createStore({
      loaded: true,
      cloud: true,
      checklist: { smtp: { checked: true } },
    }),
    groupsStore: createStore([]),
    licensing: {
      ...licensingStore,
      usersLimitReached: vi.fn(() => false),
      usersLimitExceeded: vi.fn(() => false),
    },
    organisationStore: createStore({
      isSSOEnforced: false,
    }),
    rolesStore: createStore([]),
  }
})

vi.mock("@budibase/bbui", async () => { // pragma: allowlist secret
  const [
    { default: MockInput },
    { default: MockLayout },
    { default: MockModalContent },
    { default: MockSelect },
  ] = await Promise.all([
    import("@/test/mocks/MockInput.svelte"),
    import("@/test/mocks/MockLayout.svelte"),
    import("@/test/mocks/MockModalContent.svelte"),
    import("@/test/mocks/MockSelect.svelte"),
  ])

  return {
    keepOpen: Symbol("keepOpen"),
    Helpers: {
      uuid: vi.fn(() => "session-id"),
    },
    Label: MockLayout,
    ActionButton: MockLayout,
    ModalContent: MockModalContent,
    Multiselect: MockLayout,
    InputDropdown: MockLayout,
    Select: MockSelect,
    RadioGroup: MockSelect,
    PillInput: MockInput,
    Layout: MockLayout,
    Icon: MockLayout,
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

vi.mock("@/stores/portal/groups", () => ({
  groups: groupsStore,
}))

vi.mock("@/stores/portal/licensing", () => ({
  licensing,
}))

vi.mock("@/stores/portal/admin", () => ({
  admin: adminStore,
}))

vi.mock("@/stores/portal/organisation", () => ({
  organisation: organisationStore,
}))

vi.mock("@/stores/builder", () => ({
  roles: rolesStore,
}))

import AddUserModal from "./AddUserModal.svelte"

describe("AddUserModal", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    groupsStore.set([])
    rolesStore.set([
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
    ])
  })

  it("shows the power user role when the workspace exposes it", async () => {
    render(AddUserModal, {
      props: {
        workspaceOnly: true,
        showOnboardingTypeModal: vi.fn(),
      },
    })

    await fireEvent.change(screen.getByLabelText("Select role"), {
      target: { value: Constants.BudibaseRoles.AppUser }, // pragma: allowlist secret
    })

    await waitFor(() => {
      expect(screen.getByLabelText("Select end user role")).toBeInTheDocument()
    })

    expect(
      screen.getByRole("option", {
        name: "App power user",
      })
    ).toBeInTheDocument()
  })
})
