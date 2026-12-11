import { and, or } from '@prisma/orm-postgres/orm-client';

/**
 * Builds a condition matching a tenant by name. The full term is matched
 * against firstName/lastName, and when the term contains multiple words
 * every word must match either field (in any order), so searches like
 * "mel gibson" match firstName="Mel", lastName="Gibson".
 */
export function tenantNameSearchCondition(tenant: any, term: string): any {
    const trimmed = term.trim();
    const pattern = `%${trimmed}%`;
    const words = trimmed.split(/\s+/).filter(Boolean);

    const conditions: any[] = [
        tenant.firstName.ilike(pattern),
        tenant.lastName.ilike(pattern),
    ];

    if (words.length > 1) {
        conditions.push(
            and(
                ...words.map((word) =>
                    or(
                        tenant.firstName.ilike(`%${word}%`),
                        tenant.lastName.ilike(`%${word}%`),
                    ),
                ),
            ),
        );
    }

    return or(...conditions);
}
