import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';

import { DatabaseService } from '@/database/database.service';
import { generateStubName } from '@/common/utils/stubs.utils';
import { CreatePropertyDto, PropertyStatus } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { ListPropertiesDto } from './dto/list-properties.dto';
import { ListPropertyTenantsDto } from './dto/list-property-tenants.dto';
import {PropertyUnitStatus} from "@/properties/dto/create-property-unit.dto";
import { TenancyStatus } from '@/tenancies/dto/assign-tenant.dto';

export interface PropertyWithOccupancy {
  id: string;
  managerId: string;
  name: string;
  stub: string;
  propertyUseType: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  countryId: string;
  description: string | null;
  currency: string;
  unitCount: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  occupancyRate: number;
  occupiedUnits: number;
  vacantUnits: number;
  minRent: number;
  maxRent: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface FindAllResponse {
  data: PropertyWithOccupancy[];
  pagination: PaginationMeta;
}

@Injectable()
export class PropertiesService {
  private readonly logger = new Logger(PropertiesService.name);

  constructor(private readonly prisma: DatabaseService) {}

  private async assertStubUnique(
    managerId: string,
    stub: string,
    excludePropertyId?: string,
  ) {
    const existingProperty = await this.prisma.db.orm.public.Property.where(
      (property) => {
        const conditions = [
          property.managerId.eq(managerId),
          property.stub.eq(stub),
        ];
        if (excludePropertyId) {
          conditions.push(property.id.neq(excludePropertyId));
        }
        return and(...conditions);
      },
    ).first();

    if (existingProperty) {
      this.logger.warn(
        `Property stub conflict: stub "${stub}" already exists for managerId=${managerId}`,
      );
      throw new ConflictException('A property with this name already exists');
    }
  }

  async create(managerId: string, dto: CreatePropertyDto) {
    const country = await this.prisma.db.orm.public.Country.where({
      id: dto.countryId,
    }).first();

    if (!country) {
      this.logger.warn(
        `Property create failed: countryId=${dto.countryId} not found`,
      );
      throw new NotFoundException('Country not found');
    }

    const stub = generateStubName(dto.name);
    await this.assertStubUnique(managerId, stub);

    const property = await this.prisma.db.orm.public.Property.create({
      managerId,
      name: dto.name,
      stub,
      propertyUseType: dto.propertyUseType,
      addressLine1: dto.addressLine1,
      addressLine2: dto.addressLine2,
      city: dto.city,
      state: dto.state,
      postalCode: dto.postalCode,
      country: (relation) => relation.connect({ id: dto.countryId }),
      description: dto.description,
      currency: dto.currency,
      status: dto.status ?? PropertyStatus.ACTIVE,
    });

    this.logger.log(
      `Property created: id=${property.id} name="${property.name}" managerId=${managerId}`,
    );

    return property;
  }

  async findAll(
    managerId: string,
    query: ListPropertiesDto,
  ): Promise<FindAllResponse> {
    const {
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
      country,
      status,
      propertyUseType,
      name,
    } = query;
    const skip = (page - 1) * limit;

    const filteredProperties = () => {
      let propertiesQuery = this.prisma.db.orm.public.Property.where({
        managerId,
      });

      if (country) {
        propertiesQuery = propertiesQuery.where({ countryId: country });
      }
      if (status?.length) {
        propertiesQuery = propertiesQuery.where((property) =>
          property.status.in(status),
        );
      }
      if (propertyUseType) {
        propertiesQuery = propertiesQuery.where({ propertyUseType });
      }
      if (name) {
        propertiesQuery = propertiesQuery.where((property) =>
          property.name.ilike(`%${name}%`),
        );
      }

      return propertiesQuery;
    };

    const orderByClause = (property: any) => {
      const field = (() => {
        switch (sortBy) {
          case 'name':
            return property.name;
          case 'createdAt':
            return property.createdAt;
          case 'updatedAt':
            return property.updatedAt;
          case 'status':
            return property.status;
          case 'unitCount':
            return property.unitCount;
          default:
            return property.createdAt;
        }
      })();
      return sortOrder === 'DESC' ? field.desc() : field.asc();
    };

    const [properties, totalCount] = await Promise.all([
      filteredProperties()
        .orderBy(orderByClause)
        .offset(skip)
        .limit(limit)
        .all(),
      filteredProperties().aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
    ]);

    const propertyIds = properties.map((property) => property.id);

    const propertyUnits = await this.prisma.db.orm.public.PropertyUnit.where(
      (unit) =>
        and(
          unit.managerId.eq(managerId),
          unit.propertyId.in(propertyIds),
        ),
    ).all();

    const propertiesWithOccupancy = properties.map((property) => {
      const propertyUnitsFiltered = propertyUnits.filter(
        (unit) =>
          unit.propertyId === property.id &&
          unit.status !== PropertyUnitStatus.ARCHIVED,
      );

      const occupiedUnits = propertyUnitsFiltered.filter(
        (unit) =>
          unit.status === PropertyUnitStatus.OCCUPIED ||
          unit.status === PropertyUnitStatus.NOTICE,
      ).length;

      const rents = propertyUnitsFiltered.map((unit) =>
        Number(unit.marketRent),
      );
      const minRent = rents.length > 0 ? Math.min(...rents) : 0;
      const maxRent = rents.length > 0 ? Math.max(...rents) : 0;

      const totalUnits = propertyUnitsFiltered.filter(
        (unit) => unit.status !== PropertyUnitStatus.MAINTENANCE,
      ).length;
      const occupancyRate =
        totalUnits === 0
          ? 0
          : Number(((occupiedUnits / totalUnits) * 100).toFixed(1));
      const vacantUnits = totalUnits - occupiedUnits;

      return {
        ...property,
        occupancyRate,
        occupiedUnits,
        vacantUnits,
        minRent,
        maxRent,
      };
    });

    const totalPages = Math.ceil(Number(totalCount.total) / limit);

    return {
      data: propertiesWithOccupancy,
      pagination: {
        page,
        limit,
        totalCount: Number(totalCount.total),
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async getPortfolioOccupancy(managerId: string) {
    const properties = await this.prisma.db.orm.public.Property.where({
      managerId,
      status: PropertyStatus.ACTIVE,
    }).all();
    const propertyIds = new Set(properties.map((property) => property.id));

    const propertyUnits = await this.prisma.db.orm.public.PropertyUnit.where(
      (unit) =>
        and(
          unit.managerId.eq(managerId),
          unit.propertyId.in([...propertyIds])
        ),
    ).all();

    const occupiedUnits = propertyUnits.filter(
      (unit) =>
        unit.status === PropertyUnitStatus.OCCUPIED ||
        unit.status === PropertyUnitStatus.NOTICE,
    ).length;
    const totalUnits = propertyUnits.filter(
      (unit) =>
        unit.status !== PropertyUnitStatus.ARCHIVED &&
        unit.status !== PropertyUnitStatus.MAINTENANCE,
    ).length;
    const vacantUnits = totalUnits - occupiedUnits;

    return {
      occupancyPercentage:
        totalUnits === 0
          ? 0
          : Number(((occupiedUnits / totalUnits) * 100).toFixed(1)),
      occupiedUnits,
      totalUnits,
      vacantUnits,
    };
  }

  async findTenants(
    managerId: string,
    propertyId: string,
    query: ListPropertyTenantsDto,
  ) {
    const property = await this.findOne(managerId, propertyId);
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;
    const searchTerm = query.search?.trim();

    const activeTenants = (withSearch = true) =>
      this.prisma.db.orm.public.Tenant.where({ managerId }).where((tenant) => {
        const conditions = [
          tenant.tenancies.some(
            (tenancy) =>
              and(
                tenancy.propertyId.eq(propertyId),
                tenancy.managerId.eq(managerId),
                tenancy.status.in([TenancyStatus.ACTIVE, TenancyStatus.NOTICE]),
              ),
          ),
        ];

        if (searchTerm && withSearch) {
          const pattern = `%${searchTerm}%`;
          const searchConditions = [
            tenant.firstName.ilike(pattern),
            tenant.lastName.ilike(pattern),
            tenant.phone.ilike(pattern),
          ];
          const nameParts = searchTerm.split(/\s+/).filter(Boolean);

          if (nameParts.length > 1) {
            const [firstName, ...lastNameParts] = nameParts;
            const lastName = lastNameParts.join(' ');
            searchConditions.push(
              and(
                tenant.firstName.ilike(`%${firstName}%`),
                tenant.lastName.ilike(`%${lastName}%`),
              ),
              and(
                tenant.lastName.ilike(`%${firstName}%`),
                tenant.firstName.ilike(`%${lastName}%`),
              ),
            );
          }

          const digits = searchTerm.replace(/\D/g, '');
          if (digits.length >= 3 && digits !== searchTerm) {
            searchConditions.push(tenant.phone.ilike(`%${digits}%`));
          }

          conditions.push(or(...searchConditions));
        }

        return and(...conditions);
      });

    const [tenants, total, activeTotal] = await Promise.all([
      activeTenants()
        .select('id', 'firstName', 'lastName', 'phone')
        .include('tenancies', (tenancies) =>
          tenancies
            .where((tenancy) =>
              and(
                tenancy.propertyId.eq(propertyId),
                tenancy.managerId.eq(managerId),
                tenancy.status.in([TenancyStatus.ACTIVE, TenancyStatus.NOTICE]),
              ),
            )
            .select('startDate', 'status')
            .include('unit', (unit) =>
              unit.select('unitNumber', 'marketRent'),
            )
            .orderBy((tenancy) => tenancy.startDate.desc())
            .limit(1),
        )
        .orderBy((tenant) => tenant.lastName.asc())
        .orderBy((tenant) => tenant.firstName.asc())
        .offset(offset)
        .limit(limit)
        .all(),
      activeTenants().aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
      activeTenants(false).aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
    ]);

    const totalCount = Number(total.total);
    const totalPages = Math.ceil(totalCount / limit);
    const data = tenants.map((tenant) => {
      const tenancy = tenant.tenancies[0];

      return {
        tenantId: tenant.id,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        phone: tenant.phone,
        unit: tenancy?.unit?.unitNumber ?? null,
        movedIn: tenancy?.startDate ?? null,
        monthlyRent: tenancy?.unit?.marketRent ?? null,
        status: tenancy?.status ?? null,
      };
    });

    return {
      property: {
        id: property.id,
        name: property.name,
        addressLine1: property.addressLine1,
        addressLine2: property.addressLine2,
        city: property.city,
        state: property.state,
        postalCode: property.postalCode,
        currency: property.currency,
      },
      activeCount: Number(activeTotal.total),
      data,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async findOne(managerId: string, propertyId: string) {
    const property = await this.prisma.db.orm.public.Property.where({
      id: propertyId,
      managerId,
    }).first();

    if (!property) {
      this.logger.warn(
        `Property lookup failed: id=${propertyId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Property not found');
    }

    return property;
  }

  async update(managerId: string, propertyId: string, dto: UpdatePropertyDto) {
    const existingProperty = await this.findOne(managerId, propertyId);

    const { countryId, ...rest } = dto;

    if (countryId !== undefined) {
      const country = await this.prisma.db.orm.public.Country.where({
        id: countryId,
      }).first();

      if (!country) {
        this.logger.warn(`Property update failed: countryId=${countryId} not found`);
        throw new NotFoundException('Country not found');
      }
    }

    const effectiveName = dto.name ?? existingProperty.name;
    const stub = generateStubName(effectiveName);
    await this.assertStubUnique(managerId, stub, propertyId);

    const updated = await this.prisma.db.orm.public.Property.where({
      id: propertyId,
      managerId,
    }).update({
      ...rest,
      stub,
      ...(countryId !== undefined && {
        country: (relation) => relation.connect({ id: countryId }),
      }),
    });

    this.logger.log(`Property updated: id=${propertyId} managerId=${managerId}`);

    return updated;
  }

  async archive(managerId: string, propertyId: string) {
    await this.findOne(managerId, propertyId);

    await this.prisma.db.orm.public.PropertyUnit.where({
      propertyId,
      managerId,
    }).updateAll({
      status: PropertyUnitStatus.ARCHIVED,
    });

    const archived = await this.prisma.db.orm.public.Property.where({
      id: propertyId,
      managerId,
    }).update({
      status: PropertyStatus.ARCHIVED,
    });

    this.logger.log(`Property archived: id=${propertyId} managerId=${managerId}`);

    return archived;
  }
}
