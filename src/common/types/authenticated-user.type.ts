export type AuthenticatedUser = {
    id: string;
    email: string;
    organizationId: string;
    firstName?: string;
    lastName?: string;
};
