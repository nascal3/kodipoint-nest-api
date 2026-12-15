import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';

import { DatabaseService } from '@/database/database.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Temporal } from '@js-temporal/polyfill';

type JwtPayload = {
    sub: string;
    email: string;
    orgId: string;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Register a new real-estate manager.
   */
  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.db.orm.public.User.where({
      email,
    }).first();

    if (existingUser) {
      this.logger.warn(`Registration rejected: email "${email}" already registered`);
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const { user, organization } = await this.prisma.db.transaction(
      async (tx) => {
        const orgName = `${dto.firstName.trim()} ${dto.lastName.trim()}`;
        const createdUser = await tx.orm.public.User.create({
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          address: dto.address.trim(),
          phone: dto.phone.trim(),
          organization: orgName,
          billingAddress: dto.address?.trim(),
          billingEmail: email,
          billingPhone: dto.phone.trim(),
          passwordUpdatedAt: Temporal.Now.instant(),
        });

        const createdOrg = await tx.orm.public.Organization.create({
          name: orgName,
          ownerId: createdUser.id,
          billingAddress: dto.address?.trim(),
          billingEmail: email,
          billingPhone: dto.phone.trim(),
          status: 'ACTIVE',
        });

        await tx.orm.public.OrganizationMember.create({
          organizationId: createdOrg.id,
          userId: createdUser.id,
          isOwner: true,
          status: 'ACTIVE',
        });

        return { user: createdUser, organization: createdOrg };
      },
    );

    this.logger.log(
      `User registered: id=${user.id} email=${user.email} orgId=${organization.id}`,
    );

    return {
      user: this.toSafeUser(user),
      organizationId: organization.id,
      ...this.createTokens(user.id, user.email, organization.id),
    };
  }

  /**
   * Validate login credentials.
   *
   * This method is used by the login flow and can also be
   * called by a local Passport strategy.
   */
  async validateUser(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.db.orm.public.User.where({
      email: normalizedEmail,
    }).first();

    if (!user) {
      this.logger.warn(`Login failed: no account for email "${normalizedEmail}"`);
      throw new BadRequestException({
        message: 'Wrong Email or Password',
        details: 'Wrong Email or Password',
      });
    }

    const passwordMatches = await argon2.verify(user.passwordHash, password);

    if (!passwordMatches) {
      this.logger.warn(`Login failed: invalid password for userId=${user.id}`);
      throw new BadRequestException({
        message: 'Wrong Email or Password',
        details: 'Wrong Email or Password',
      });
    }

    return user;
  }

  /**
   * Log in an existing manager.
   */
  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);
    const organizationId = await this.resolvePrimaryOrganizationId(user.id);

    this.logger.log(
      `User logged in: id=${user.id} email=${user.email} orgId=${organizationId}`,
    );

    return {
      user: this.toSafeUser(user),
      organizationId,
      ...this.createTokens(user.id, user.email, organizationId),
    };
  }

  private async resolvePrimaryOrganizationId(userId: string): Promise<string> {
    const membership = await this.prisma.db.orm.public.OrganizationMember
      .where({
        userId,
        status: 'ACTIVE',
      })
      .first();

    if (!membership) {
      throw new UnauthorizedException(
        'No active organization membership found for this account',
      );
    }

    return membership.organizationId;
  }

  /**
   * Create the JWT payload and access token.
   */
  private createTokens(userId: string, email: string, orgId: string) {
    const payload: JwtPayload = {
      sub: userId,
      email,
      orgId,
    };

    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN', '15m');

    return {
      accessToken: this.jwtService.sign(payload, {
        secret: this.getJwtSecret(),
        expiresIn: expiresIn as any,
      }),
    };
  }

  /**
   * Find or create a user authenticated through Google OAuth.
   *
   * Google email must be verified before calling this method.
   */
  async validateGoogleUser(profile: {
    googleId: string;
    email: string;
    firstName: string;
    lastName: string;
    picture?: string;
  }) {
    const email = profile.email.trim().toLowerCase();

    // 1. Check whether this Google account is already linked.
    const existingOAuthAccount =
      await this.prisma.db.orm.public.OAuthAccount.where({
        provider: 'google',
        providerAccountId: profile.googleId,
      }).first();

    if (existingOAuthAccount) {
      const user = await this.prisma.db.orm.public.User.where({
        id: existingOAuthAccount.userId,
      }).first();

      if (!user) {
        this.logger.error(
          `Google OAuth account ${profile.googleId} is linked to missing userId=${existingOAuthAccount.userId}`,
        );
        throw new UnauthorizedException(
          'The Google account is linked to a missing user',
        );
      }

      return user;
    }

    // 2. Check whether a user already exists with this email.
    const existingUser = await this.prisma.db.orm.public.User.where({
      email,
    }).first();

    if (existingUser) {
      // Link Google to the existing user.
      await this.prisma.db.orm.public.OAuthAccount.create({
        userId: existingUser.id,
        provider: 'google',
        providerAccountId: profile.googleId,
      });

      this.logger.log(
        `Google account linked to existing user: userId=${existingUser.id} email=${email}`,
      );

      return existingUser;
    }

    // 3. Create a new user.
    const firstName = profile.firstName.trim();
    const lastName = profile.lastName.trim();

    // Generate an unusable-by-the-user password for an
    // OAuth-only account, assuming passwordHash is required.
    const passwordHash = await argon2.hash(
      require('node:crypto').randomBytes(32).toString('hex'),
    );

    const user = await this.prisma.db.transaction(async (tx) => {
      const orgName = `${firstName} ${lastName}`.trim() || email;
      const createdUser = await tx.orm.public.User.create({
        email,
        passwordHash,
        firstName,
        lastName,
        address: '',
        phone: '',
        organization: orgName,
        billingAddress: '',
        billingEmail: email,
        billingPhone: '',
        passwordUpdatedAt: Temporal.Now.instant(),
      });

      const createdOrg = await tx.orm.public.Organization.create({
        name: orgName,
        ownerId: createdUser.id,
        billingAddress: '',
        billingEmail: email,
        billingPhone: '',
        status: 'ACTIVE',
      });

      await tx.orm.public.OrganizationMember.create({
        organizationId: createdOrg.id,
        userId: createdUser.id,
        isOwner: true,
        status: 'ACTIVE',
      });

      await tx.orm.public.OAuthAccount.create({
        userId: createdUser.id,
        provider: 'google',
        providerAccountId: profile.googleId,
      });

      return createdUser;
    });

    this.logger.log(`User registered via Google OAuth: id=${user.id} email=${email}`);

    return { ...user, newUser: true };
  }

  /**
   * Log in an existing user authenticated through Google OAuth.
   */
  async loginWithGoogle(profile: {
    googleId: string;
    email: string;
    firstName: string;
    lastName: string;
    picture?: string;
  }) {
    const user = await this.validateGoogleUser(profile);
    const organizationId = await this.resolvePrimaryOrganizationId(user.id);

    return {
      user: this.toSafeUser(user),
      organizationId,
      ...this.createTokens(user.id, user.email, organizationId),
    };
  }

  /**
   * Remove sensitive fields before returning a user.
   */
  private toSafeUser<
    T extends {
      passwordHash: string;
    },
  >(user: T) {
    const { passwordHash: _passwordHash, ...safeUser } = user;

    return safeUser;
  }

  private getJwtSecret(): string {
    const secret = this.configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new Error('JWT_SECRET is not configured');
    }

    return secret;
  }
}
