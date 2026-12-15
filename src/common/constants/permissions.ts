export const Permission = {
    PROPERTIES_READ: 'properties:read',
    PROPERTIES_WRITE: 'properties:write',
    PROPERTY_UNITS_READ: 'property_units:read',
    PROPERTY_UNITS_WRITE: 'property_units:write',
    PROPERTY_CHARGES_READ: 'property_charges:read',
    PROPERTY_CHARGES_WRITE: 'property_charges:write',
    TENANTS_READ: 'tenants:read',
    TENANTS_WRITE: 'tenants:write',
    TENANCIES_READ: 'tenancies:read',
    TENANCIES_WRITE: 'tenancies:write',
    INVOICES_READ: 'invoices:read',
    INVOICES_WRITE: 'invoices:write',
    PAYMENTS_READ: 'payments:read',
    PAYMENTS_WRITE: 'payments:write',
    PAYMENT_ALLOCATIONS_READ: 'payment_allocations:read',
    PAYMENT_ALLOCATIONS_WRITE: 'payment_allocations:write',
    RECEIPTS_READ: 'receipts:read',
    RECEIPTS_WRITE: 'receipts:write',
    DOCUMENTS_READ: 'documents:read',
    DOCUMENTS_WRITE: 'documents:write',
    REPORTS_READ: 'reports:read',
    MEMBERS_READ: 'members:read',
    MEMBERS_MANAGE: 'members:manage',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

export const ALL_PERMISSIONS: Permission[] = Object.values(Permission);

export interface PermissionCatalogItem {
    key: Permission;
    resource: string;
    action: string;
    description: string;
}

export const PERMISSION_CATALOG: PermissionCatalogItem[] = [
    {
        key: Permission.PROPERTIES_READ,
        resource: 'properties',
        action: 'read',
        description: 'View properties and portfolio occupancy',
    },
    {
        key: Permission.PROPERTIES_WRITE,
        resource: 'properties',
        action: 'write',
        description: 'Create, update, and archive properties',
    },
    {
        key: Permission.PROPERTY_UNITS_READ,
        resource: 'property_units',
        action: 'read',
        description: 'View property units and unit charges',
    },
    {
        key: Permission.PROPERTY_UNITS_WRITE,
        resource: 'property_units',
        action: 'write',
        description: 'Create, update, and archive property units',
    },
    {
        key: Permission.PROPERTY_CHARGES_READ,
        resource: 'property_charges',
        action: 'read',
        description: 'View property charge definitions',
    },
    {
        key: Permission.PROPERTY_CHARGES_WRITE,
        resource: 'property_charges',
        action: 'write',
        description: 'Create, update, and archive property charges',
    },
    {
        key: Permission.TENANTS_READ,
        resource: 'tenants',
        action: 'read',
        description: 'View tenant profiles and balances',
    },
    {
        key: Permission.TENANTS_WRITE,
        resource: 'tenants',
        action: 'write',
        description: 'Create and update tenant records',
    },
    {
        key: Permission.TENANCIES_READ,
        resource: 'tenancies',
        action: 'read',
        description: 'View tenancy agreements',
    },
    {
        key: Permission.TENANCIES_WRITE,
        resource: 'tenancies',
        action: 'write',
        description: 'Create, update, and end tenancies',
    },
    {
        key: Permission.INVOICES_READ,
        resource: 'invoices',
        action: 'read',
        description: 'View invoices and invoice items',
    },
    {
        key: Permission.INVOICES_WRITE,
        resource: 'invoices',
        action: 'write',
        description: 'Create, issue, update, and transfer invoice balances',
    },
    {
        key: Permission.PAYMENTS_READ,
        resource: 'payments',
        action: 'read',
        description: 'View payments',
    },
    {
        key: Permission.PAYMENTS_WRITE,
        resource: 'payments',
        action: 'write',
        description: 'Record and reverse payments',
    },
    {
        key: Permission.PAYMENT_ALLOCATIONS_READ,
        resource: 'payment_allocations',
        action: 'read',
        description: 'View payment allocations',
    },
    {
        key: Permission.PAYMENT_ALLOCATIONS_WRITE,
        resource: 'payment_allocations',
        action: 'write',
        description: 'Create and manage payment allocations',
    },
    {
        key: Permission.RECEIPTS_READ,
        resource: 'receipts',
        action: 'read',
        description: 'View receipts',
    },
    {
        key: Permission.RECEIPTS_WRITE,
        resource: 'receipts',
        action: 'write',
        description: 'Issue and send receipts',
    },
    {
        key: Permission.DOCUMENTS_READ,
        resource: 'documents',
        action: 'read',
        description: 'Download generated PDFs and documents',
    },
    {
        key: Permission.DOCUMENTS_WRITE,
        resource: 'documents',
        action: 'write',
        description: 'Generate and send documents via email or SMS',
    },
    {
        key: Permission.REPORTS_READ,
        resource: 'reports',
        action: 'read',
        description: 'View financial and occupancy reports',
    },
    {
        key: Permission.MEMBERS_READ,
        resource: 'members',
        action: 'read',
        description: 'View organization members and their permissions',
    },
    {
        key: Permission.MEMBERS_MANAGE,
        resource: 'members',
        action: 'manage',
        description: 'Invite members and manage member permissions and status',
    },
];

export const PERMISSION_TEMPLATES: Record<string, Permission[]> = {
    ADMIN: [...ALL_PERMISSIONS],
    PROPERTY_MANAGER: [
        Permission.PROPERTIES_READ,
        Permission.PROPERTIES_WRITE,
        Permission.PROPERTY_UNITS_READ,
        Permission.PROPERTY_UNITS_WRITE,
        Permission.PROPERTY_CHARGES_READ,
        Permission.PROPERTY_CHARGES_WRITE,
        Permission.TENANTS_READ,
        Permission.TENANTS_WRITE,
        Permission.TENANCIES_READ,
        Permission.TENANCIES_WRITE,
        Permission.INVOICES_READ,
        Permission.RECEIPTS_READ,
        Permission.DOCUMENTS_READ,
        Permission.REPORTS_READ,
    ],
    ACCOUNTANT: [
        Permission.PROPERTIES_READ,
        Permission.PROPERTY_UNITS_READ,
        Permission.PROPERTY_CHARGES_READ,
        Permission.TENANTS_READ,
        Permission.TENANCIES_READ,
        Permission.INVOICES_READ,
        Permission.INVOICES_WRITE,
        Permission.PAYMENTS_READ,
        Permission.PAYMENTS_WRITE,
        Permission.PAYMENT_ALLOCATIONS_READ,
        Permission.PAYMENT_ALLOCATIONS_WRITE,
        Permission.RECEIPTS_READ,
        Permission.RECEIPTS_WRITE,
        Permission.DOCUMENTS_READ,
        Permission.DOCUMENTS_WRITE,
        Permission.REPORTS_READ,
    ],
    VIEWER: [
        Permission.PROPERTIES_READ,
        Permission.PROPERTY_UNITS_READ,
        Permission.PROPERTY_CHARGES_READ,
        Permission.TENANTS_READ,
        Permission.TENANCIES_READ,
        Permission.INVOICES_READ,
        Permission.PAYMENTS_READ,
        Permission.PAYMENT_ALLOCATIONS_READ,
        Permission.RECEIPTS_READ,
        Permission.DOCUMENTS_READ,
        Permission.REPORTS_READ,
    ],
};
