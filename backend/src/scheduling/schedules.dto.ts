import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RevisionDto } from '../identity-access/accounts.dto';

export class CreateScheduleDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  selectedClubIds?: string[];
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID('4')
  predecessorVersionId?: string;
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  replacementReason?: string;
}

export class AllocationPatchDto {
  @IsUUID('4') itemId!: string;
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  scheduledAt?: string | null;
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsUUID('4')
  stadiumId?: string | null;
}
export class PatchScheduleDto extends RevisionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(380)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AllocationPatchDto)
  items!: AllocationPatchDto[];
}
export class RegenerateScheduleDto extends RevisionDto {
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  selectedClubIds!: string[];
  @IsIn([true]) replacementConfirmed!: true;
  @IsString() reason!: string;
}

export class ScheduleDecisionDto extends RevisionDto {
  @IsUUID('4') submittedVersionId!: string;
}
export class ScheduleReturnDto extends ScheduleDecisionDto {
  @IsString() reason!: string;
}
export class ApproveScheduleDto extends ScheduleDecisionDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/) reviewedContentDigest!: string;
  @IsString() @Matches(/^[a-f0-9]{64}$/) reviewedBasisDigest!: string;
  @IsArray()
  @ArrayMaxSize(380)
  @IsUUID('4', { each: true })
  acknowledgedOutsideSeasonItemIds!: string[];
}
