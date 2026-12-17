import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { GoogleOAuthGuard } from '@/auth/guards/google-oauth.guard';
import { AuthService } from '@/auth/auth.service';
import { RegisterDto } from '@/auth/dto/register.dto';
import { LoginDto } from '@/auth/dto/login.dto';
import { SelectOrganizationDto } from '@/auth/dto/select-organization.dto';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { Public } from '@/common/decorators/public.decorator';

interface GoogleAuthenticatedUser {
  googleId: string;
  email: string;
  firstName: string;
  lastName: string;
  picture?: string;
}

@ApiTags('Auth')
@Public()
@Controller({
  path: 'auth',
  version: '1',
})
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new user account' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate user and return access token' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('select-organization')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Select an organization after login and return access token scoped to it',
  })
  selectOrganization(@Body() dto: SelectOrganizationDto) {
    return this.authService.selectOrganization(dto);
  }

  @Get('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Initiate Google OAuth login flow' })
  googleLogin(): void {
    // Passport handles the redirect to Google.
  }

  @Get('google/redirect')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({
    summary: 'Handle Google OAuth callback and redirect to frontend',
  })
  async googleCallback(
    @Req()
    req: Request & { user: GoogleAuthenticatedUser },
    @Res()
    res: Response,
  ) {
    if (!req.user) {
      throw new UnauthorizedException('Google authentication failed');
    }

    // Generate your application's JWT for the authenticated user.
    const result = await this.authService.loginWithGoogle(req.user);

    const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');
    const userParam = `user=${encodeURIComponent(JSON.stringify(result.user))}`;

    if ('requiresOrganizationSelection' in result) {
      // The user belongs to multiple organizations. Hand the selection
      // token and eligible organizations to the frontend so it can
      // call POST /auth/select-organization.
      return res.redirect(
        `${frontendUrl}/auth/callback?requiresOrganizationSelection=true` +
          `&selectionToken=${encodeURIComponent(result.selectionToken)}` +
          `&organizations=${encodeURIComponent(JSON.stringify(result.organizations))}` +
          `&${userParam}`,
      );
    }

    // Redirect to your frontend after successful authentication.
    // http://localhost:4200/auth/callback?accessToken=YOUR_TOKEN&user={"firstName":"John","lastName":"Doe","email":"john@example.com"}
    return res.redirect(
      `${frontendUrl}/auth/callback?accessToken=${result.accessToken}&${userParam}`,
    );
  }
}
