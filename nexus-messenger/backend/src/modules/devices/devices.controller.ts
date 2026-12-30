import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto, UploadDeviceKeysDto } from './dto/device.dto';

@ApiTags('Devices')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get()
  @ApiOperation({ summary: 'List devices owned by the authenticated user' })
  listMyDevices(@CurrentUser() auth: AuthContext) {
    return this.devicesService.listMyDevices(auth);
  }

  @Post()
  @ApiOperation({ summary: 'Register a new device for the authenticated user' })
  registerDevice(
    @CurrentUser() auth: AuthContext,
    @Body() dto: RegisterDeviceDto,
  ) {
    return this.devicesService.registerDevice(auth, dto);
  }

  @Post(':deviceId/keys')
  @ApiOperation({ summary: 'Upload or rotate public E2EE keys for a device' })
  uploadKeys(
    @CurrentUser() auth: AuthContext,
    @Param('deviceId', new ParseUUIDPipe()) deviceId: string,
    @Body() dto: UploadDeviceKeysDto,
  ) {
    return this.devicesService.uploadKeys(auth, deviceId, dto);
  }

  @Get('users/:userId/keys')
  @ApiOperation({ summary: 'Fetch active public key bundles for a target user' })
  getUserKeys(@Param('userId', new ParseUUIDPipe()) userId: string) {
    return this.devicesService.getUserPublicKeyBundles(userId);
  }

  @Delete(':deviceId')
  @ApiOperation({ summary: 'Revoke a device and all its active sessions and keys' })
  revokeDevice(
    @CurrentUser() auth: AuthContext,
    @Param('deviceId', new ParseUUIDPipe()) deviceId: string,
  ) {
    return this.devicesService.revokeDevice(auth, deviceId);
  }
}
