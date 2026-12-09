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
import { ApproveScheduleDto } from './schedules.dto';

export class ScheduleChangeItemDto {
  @IsUUID('4') matchId!: string;
  @IsUUID('4') expectedScheduleRevisionId!: string;
  @IsString() @Matches(/^[1-9][0-9]{0,18}$/) expectedMatchRevision!: string;
  @ValidateIf((_, value: unknown) => value !== undefined) @IsString() proposedAt?: string;
  @ValidateIf((_, value: unknown) => value !== undefined) @IsUUID('4') proposedStadiumId?: string;
}
export class CreateScheduleChangeDto {
  @IsIn(['ALLOCATE', 'POSTPONE']) action!: 'ALLOCATE' | 'POSTPONE';
  @IsString() reason!: string;
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  supportingBasis?: string | null;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(380)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ScheduleChangeItemDto)
  items!: ScheduleChangeItemDto[];
}
export class ChangeVersionDto extends RevisionDto {
  @IsUUID('4') versionId!: string;
}
export class PatchScheduleChangeDto extends ChangeVersionDto {
  @ValidateIf((_, v: unknown) => v !== undefined) @IsIn(['ALLOCATE', 'POSTPONE']) action?:
    'ALLOCATE' | 'POSTPONE';
  @ValidateIf((_, v: unknown) => v !== undefined) @IsString() reason?: string;
  @ValidateIf((_, v: unknown) => v !== undefined && v !== null) @IsString() supportingBasis?:
    string | null;
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(380)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ScheduleChangeItemDto)
  items?: ScheduleChangeItemDto[];
}
export class SuccessorScheduleChangeDto extends CreateScheduleChangeDto {
  @IsUUID('4') predecessorVersionId!: string;
  @IsString() @Matches(/^[1-9][0-9]{0,18}$/) expectedRevision!: string;
}
export class ChangeNoPlayDto {
  @IsUUID('4') matchId!: string;
  @IsString() summary!: string;
  @ValidateIf((_, value: unknown) => value !== undefined) @IsString() reference?: string;
}
export class ApproveScheduleChangeDto extends ApproveScheduleDto {
  @IsArray()
  @ArrayMaxSize(380)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ChangeNoPlayDto)
  noPlayEvidence!: ChangeNoPlayDto[];
}
