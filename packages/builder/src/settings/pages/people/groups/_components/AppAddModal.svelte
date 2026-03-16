<script>
  import {
    Body,
    Layout,
    ModalContent,
    Multiselect,
    Select,
    keepOpen,
    notifications,
  } from "@budibase/bbui"
  import { API } from "@/api"
  import GlobalRoleSelect from "@/components/common/GlobalRoleSelect.svelte"
  import { appsStore } from "@/stores/portal/apps"
  import { groups } from "@/stores/portal/groups"
  import { Constants } from "@budibase/frontend-core"
  import GroupIcon from "./GroupIcon.svelte"

  export let groupId

  const workspaceRoleOptions = Constants.BudibaseRoleOptions.filter(
    option =>
      option.value === Constants.BudibaseRoles.Creator ||
      option.value === Constants.BudibaseRoles.AppUser
  )

  let selectedWorkspaceIds = []
  let selectedRole = Constants.BudibaseRoles.AppUser
  let selectedEndUserRole = Constants.Roles.BASIC
  let workspaceSearchTerm = ""
  let workspaceRolesById = {}
  let workspaceRolesLoadFailed = false
  let workspaceRolesLoaded = false
  let roleRequestId = 0

  const builtInEndUserRoles = [Constants.Roles.BASIC, Constants.Roles.ADMIN]
  const excludedRoleIds = [
    ...builtInEndUserRoles,
    Constants.Roles.PUBLIC,
    Constants.Roles.CREATOR,
    Constants.Roles.GROUP,
  ]

  $: group = $groups.find(x => x._id === groupId)
  $: commonWorkspaceRoles = getCommonWorkspaceRoles(
    selectedWorkspaceIdsForSubmit,
    workspaceRolesById
  )
  $: roleColorLookup = commonWorkspaceRoles.reduce((acc, role) => {
    acc[role._id] = role.uiMetadata?.color
    return acc
  }, {})
  $: customEndUserRoleOptions = commonWorkspaceRoles
    .filter(role => !excludedRoleIds.includes(role._id))
    .map(role => ({
      label: role.uiMetadata?.displayName || role.name || "Custom role",
      value: role._id,
      color:
        role.uiMetadata?.color ||
        "var(--spectrum-global-color-static-magenta-400)",
    }))
  $: defaultEndUserRoleOptions = [
    {
      label: "Basic user",
      value: Constants.Roles.BASIC,
      color: roleColorLookup[Constants.Roles.BASIC],
    },
    {
      label: "Admin user",
      value: Constants.Roles.ADMIN,
      color: roleColorLookup[Constants.Roles.ADMIN],
    },
  ]
  $: endUserRoleOptions =
    selectedWorkspaceIdsForSubmit.length && workspaceRolesLoaded
      ? [...defaultEndUserRoleOptions, ...customEndUserRoleOptions]
      : defaultEndUserRoleOptions
  $: assignedWorkspaceIds = groups.getGroupAppIds(group)
  $: workspaceOptions = Object.values(
    $appsStore.apps.reduce((acc, app) => {
      const prodAppId = appsStore.getProdAppID(app.devId)
      if (assignedWorkspaceIds.includes(prodAppId) || acc[prodAppId]) {
        return acc
      }
      acc[prodAppId] = {
        label: app.name,
        value: prodAppId,
      }
      return acc
    }, {})
  ).sort((a, b) => a.label.localeCompare(b.label))
  $: validOptionIds = workspaceOptions.map(option => option.value)
  $: selectedWorkspaceIdsForSubmit = selectedWorkspaceIds.filter(id =>
    validOptionIds.includes(id)
  )
  $: selectedWorkspaceRoleKey = selectedWorkspaceIdsForSubmit
    .slice()
    .sort()
    .join("|")
  $: if (!selectedWorkspaceRoleKey) {
    workspaceRolesById = {}
    workspaceRolesLoadFailed = false
    workspaceRolesLoaded = false
  } else {
    fetchWorkspaceRoles(selectedWorkspaceIdsForSubmit, selectedWorkspaceRoleKey)
  }
  $: if (
    selectedRole === Constants.BudibaseRoles.AppUser && // pragma: allowlist secret
    workspaceRolesLoaded &&
    !endUserRoleOptions.find(option => option.value === selectedEndUserRole)
  ) {
    selectedEndUserRole = Constants.Roles.BASIC
  }
  $: confirmDisabled =
    !selectedWorkspaceIdsForSubmit.length ||
    (selectedRole === Constants.BudibaseRoles.AppUser && // pragma: allowlist secret
      !workspaceRolesLoaded) ||
    (selectedRole === Constants.BudibaseRoles.AppUser && // pragma: allowlist secret
      workspaceRolesLoadFailed) ||
    (selectedRole === Constants.BudibaseRoles.AppUser && // pragma: allowlist secret
      !selectedEndUserRole)

  export function reset() {
    selectedWorkspaceIds = []
    selectedRole = Constants.BudibaseRoles.AppUser
    selectedEndUserRole = Constants.Roles.BASIC
    workspaceSearchTerm = ""
    workspaceRolesById = {}
    workspaceRolesLoadFailed = false
    workspaceRolesLoaded = false
  }

  function getCommonWorkspaceRoles(workspaceIds, rolesById) {
    if (!workspaceIds.length) {
      return []
    }

    const roleLookups = workspaceIds
      .map(workspaceId => {
        const workspaceRoles = rolesById[workspaceId]
        if (!workspaceRoles?.length) {
          return null
        }
        return workspaceRoles.reduce((acc, role) => {
          acc[role._id] = role
          return acc
        }, {})
      })
      .filter(Boolean)

    if (roleLookups.length !== workspaceIds.length) {
      return []
    }

    const [firstLookup, ...remainingLookups] = roleLookups
    return Object.values(firstLookup).filter(role =>
      remainingLookups.every(lookup => lookup[role._id])
    )
  }

  async function fetchWorkspaceRoles(workspaceIds, workspaceRoleKey) {
    const requestId = ++roleRequestId
    workspaceRolesLoadFailed = false
    workspaceRolesLoaded = false
    try {
      const responses = await Promise.all(
        workspaceIds.map(async workspaceId => {
          const response = await API.getRolesForApp(workspaceId)
          return [workspaceId, response?.roles || []]
        })
      )
      if (
        requestId !== roleRequestId ||
        workspaceRoleKey !== selectedWorkspaceRoleKey
      ) {
        return
      }
      workspaceRolesById = Object.fromEntries(responses)
    } catch (error) {
      if (
        requestId !== roleRequestId ||
        workspaceRoleKey !== selectedWorkspaceRoleKey
      ) {
        return
      }
      workspaceRolesById = {}
      workspaceRolesLoadFailed = true
      notifications.error("Error loading workspace roles")
    } finally {
      if (
        requestId === roleRequestId &&
        workspaceRoleKey === selectedWorkspaceRoleKey
      ) {
        workspaceRolesLoaded = true
      }
    }
  }

  const getWorkspaceRole = () => {
    if (selectedRole === Constants.BudibaseRoles.Creator) {
      return Constants.Roles.CREATOR
    }
    return selectedEndUserRole || Constants.Roles.BASIC
  }

  const onConfirm = async () => {
    if (confirmDisabled) {
      return keepOpen
    }
    try {
      await groups.addApps(
        groupId,
        selectedWorkspaceIdsForSubmit,
        getWorkspaceRole()
      )
      reset()
    } catch (error) {
      notifications.error("Error assigning workspaces")
      return keepOpen
    }
  }
</script>

<ModalContent
  {onConfirm}
  size="M"
  title="Assign workspaces"
  confirmText="Assign"
  disabled={confirmDisabled}
>
  <Layout noPadding gap="S">
    <div class="group-name">
      <GroupIcon {group} size="S" />
      <Body><b>{group?.name}</b></Body>
    </div>
    <Multiselect
      bind:value={selectedWorkspaceIds}
      bind:searchTerm={workspaceSearchTerm}
      label="Workspaces"
      options={workspaceOptions}
      getOptionLabel={option => option.label}
      getOptionValue={option => option.value}
      placeholder={workspaceOptions.length
        ? "Select workspaces"
        : "No available workspaces"}
      searchPlaceholder="Search workspace"
      autocomplete
    />
    <GlobalRoleSelect
      bind:value={selectedRole}
      options={workspaceRoleOptions}
    />
    {#if selectedRole === Constants.BudibaseRoles.AppUser}
      <Select
        label="Select end user role"
        bind:value={selectedEndUserRole}
        options={endUserRoleOptions}
        getOptionLabel={option => option.label}
        getOptionValue={option => option.value}
        getOptionColour={option => option.color}
        placeholder={false}
      />
    {/if}
  </Layout>
</ModalContent>

<style>
  .group-name {
    display: flex;
    align-items: center;
    gap: var(--spacing-s);
  }
</style>
