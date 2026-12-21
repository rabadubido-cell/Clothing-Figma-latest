# Operations workspaces

- Each route has its own `<section>/page.tsx`. `_shared/WorkspaceRoute.tsx` enforces access and loads the existing operation data before rendering the shared app shell.
- The matching feature folder in `../_components/operations/` holds the workspace, its view, its page-specific interaction state, and its dialog files. For a starting example, see `warehouses/WarehousesWorkspace.tsx` and `warehouses/TransferModal.tsx`.
- Open dialogs from the feature workspace and build them on `OperationsModal.tsx`. Shared inputs and confirmation layouts live in `operations/shared/`. Reused workflows (such as QR stock-in and replenishment suggestions) are imported rather than copied.
- Server mutations keep the existing `/api/app/operations` endpoint. `src/backend/operations/handle-operation.ts` handles authentication, dispatch, and transactions; catalog, stock, sales, purchasing, and receiving handlers live in separate modules.
