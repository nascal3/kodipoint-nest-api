import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { PropertyIncomeReportDto } from './dto/property-income-report.dto';
import { PropertyInvoicesReportDto } from './dto/property-invoices-report.dto';
import { TenantInvoicesReportDto } from './dto/tenant-invoices-report.dto';
import { AllPropertiesIncomeReportDto } from './dto/all-properties-income-report.dto';
import { TotalRentOwedReportDto } from './dto/total-rent-owed-report.dto';
import { InvoiceTableReportDto } from './dto/invoice-table-report.dto';
import { InvoiceSummaryReportDto } from './dto/invoice-summary-report.dto';
import { ProjectedRentReportDto } from './dto/projected-rent-report.dto';
import { Permission } from '@/common/constants/permissions';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermissions } from '@/common/decorators/require-permissions.decorator';

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard)
@RequirePermissions(Permission.REPORTS_READ)
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('property-income')
  @ApiOperation({
    summary: 'Track income over a property over a given period of time',
  })
  getPropertyIncomeReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: PropertyIncomeReportDto,
  ) {
    return this.reportsService.getPropertyIncomeReport(managerId, dto);
  }

  @Get('property-invoices')
  @ApiOperation({
    summary: 'View invoices issued for a property vs the ones paid',
  })
  getPropertyInvoicesReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: PropertyInvoicesReportDto,
  ) {
    return this.reportsService.getPropertyInvoicesReport(managerId, dto);
  }

  @Get('tenant-invoices')
  @ApiOperation({
    summary: 'View invoices issued to a tenant vs the ones paid',
  })
  getTenantInvoicesReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: TenantInvoicesReportDto,
  ) {
    return this.reportsService.getTenantInvoicesReport(managerId, dto);
  }

  @Get('all-properties-income')
  @ApiOperation({
    summary: 'Track income of all properties over a given period of time',
  })
  getAllPropertiesIncomeReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: AllPropertiesIncomeReportDto,
  ) {
    return this.reportsService.getAllPropertiesIncomeReport(managerId, dto);
  }

  @Get('total-rent-owed')
  @ApiOperation({
    summary:
      'Track how much money is owed in rent overall on all properties over a given period of time',
  })
  getTotalRentOwedReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: TotalRentOwedReportDto,
  ) {
    return this.reportsService.getTotalRentOwedReport(managerId, dto);
  }

  @Get('invoice-summary')
  @ApiOperation({
    summary:
      'Get aggregated invoice KPIs (invoiced, collected, unpaid) for a period',
  })
  getInvoiceSummaryReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: InvoiceSummaryReportDto,
  ) {
    return this.reportsService.getInvoiceSummaryReport(managerId, dto);
  }

  @Get('invoices')
  @ApiOperation({
    summary: 'List invoices with payment details for the invoice table',
  })
  getInvoiceTableReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: InvoiceTableReportDto,
  ) {
    return this.reportsService.getInvoiceTableReport(managerId, dto);
  }

  @Get('projected-rent')
  @ApiOperation({
    summary: 'Get projected monthly rent based on all occupied units',
  })
  getProjectedRentReport(
    @CurrentUser('organizationId') managerId: string,
    @Query() dto: ProjectedRentReportDto,
  ) {
    return this.reportsService.getProjectedRentReport(managerId, dto);
  }
}
