import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RevisionDto } from '../identity-access/accounts.dto';

const optional = (_: unknown, value: unknown) => value !== undefined;
const nullable = (_: unknown, value: unknown) => value !== undefined && value !== null;
const revision = /^[1-9][0-9]{0,18}$/;
const digest = /^[a-f0-9]{64}$/;

export class CreateReportDto {
  @IsString() @Matches(revision) expectedMatchRevision!: string;
  @ValidateIf(optional) @IsString() @Matches(revision) expectedCaseRevision?: string;
  @ValidateIf(optional) @IsUUID('4') predecessorVersionId?: string;
}
export class ReportAppearanceDto {
  @ValidateIf(optional) @IsUUID('4') id?: string;
  @IsUUID('4') playerId!: string;
  @IsUUID('4') clubId!: string;
  @IsUUID('4') registrationVersionId!: string;
  @IsString() matchPositionCode!: string;
}
class ReportEventDto {
  @ValidateIf(optional) @IsUUID('4') id?: string;
  @IsUUID('4') appearancePlayerId!: string;
  @IsInt() @Min(1) @Max(90) mainMinute!: number;
  @IsInt() @Min(0) @Max(2147483647) addedMinute!: number;
}
export class ReportGoalDto extends ReportEventDto {
  @IsUUID('4') goalTypeId!: string;
}
export class ReportCardDto extends ReportEventDto {
  @IsUUID('4') cardTypeId!: string;
}
export class ReportContentDto {
  @ValidateIf(nullable) @IsString() actualKickoff?: string | null;
  @ValidateIf(nullable) @IsString() actualEnd?: string | null;
  @ValidateIf(nullable) @IsInt() @Min(0) @Max(2147483647) enteredHomeScore?: number | null;
  @ValidateIf(nullable) @IsInt() @Min(0) @Max(2147483647) enteredAwayScore?: number | null;
  @ValidateIf(nullable) @IsString() refereeName?: string | null;
  @ValidateIf(nullable) @IsString() originalReportReference?: string | null;
  @ValidateIf(optional) @IsBoolean() signatureCrossChecked?: boolean;
  @ValidateIf(nullable) @IsString() discrepancyReason?: string | null;
  @ValidateIf(nullable) @IsUUID('4') historicalScheduleRevisionId?: string | null;
  @ValidateIf(optional) @IsBoolean() reconciliationRequested?: boolean;
  @ValidateIf(optional)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportAppearanceDto)
  appearances?: ReportAppearanceDto[];
  @ValidateIf(optional)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportGoalDto)
  goals?: ReportGoalDto[];
  @ValidateIf(optional)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportCardDto)
  cards?: ReportCardDto[];
}
export class SaveReportDto extends RevisionDto {
  @ValidateIf(optional) @IsUUID('4') reviewedScheduleRevisionId?: string;
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsObject() @ValidateNested() @Type(() => ReportContentDto) content!: ReportContentDto;
}
export const reportCategories = [
  'MATCH',
  'ACTUAL_TIME',
  'SCHEDULE',
  'REGISTRATION',
  'APPEARANCE',
  'GOAL',
  'CARD',
  'SCORE',
  'REFEREE',
  'AUTHORITY',
  'REVIEW',
] as const;
export class ValidateReportDto extends RevisionDto {
  @ValidateIf(optional) @IsInt() @Min(1) page?: number;
  @ValidateIf(optional) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @ValidateIf(optional) @IsIn(reportCategories) category?: string;
  @ValidateIf(optional) @IsIn(['BLOCKING']) severity?: string;
  @ValidateIf(optional) @IsString() @Matches(digest) reviewedContentDigest?: string;
  @ValidateIf(optional) @IsString() @Matches(digest) reviewedBasisDigest?: string;
}
export class SubmitReportDto extends RevisionDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsString() @Matches(revision) expectedMatchRevision!: string;
  @IsString() @Matches(digest) reviewedContentDigest!: string;
  @IsString() @Matches(digest) reviewedBasisDigest!: string;
}
export class ProcessReportDto extends RevisionDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsUUID('4') submittedVersionId!: string;
  @IsString() reason!: string;
}
export class ConfirmReportDto extends SubmitReportDto {
  @IsUUID('4') submittedVersionId!: string;
}
export class CreateCorrectionDto {
  @IsString() @Matches(revision) expectedMatchRevision!: string;
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsUUID('4') baseOfficialReportVersionId!: string;
  @IsString() correctionReason!: string;
}
export class CreateCorrectionSuccessorDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsUUID('4') predecessorVersionId!: string;
  @IsUUID('4') baseOfficialReportVersionId!: string;
  @IsString() correctionReason!: string;
}
export class SubmitCorrectionDto extends SubmitReportDto {
  @IsUUID('4') baseOfficialReportVersionId!: string;
}
export class ReviewCorrectionBaselineDto extends SubmitCorrectionDto {
  @IsString() correctionReason!: string;
}
export class ApproveCorrectionDto extends ConfirmReportDto {
  @IsUUID('4') baseOfficialReportVersionId!: string;
}
class ProgressionDto {
  @IsString() @Matches(revision) expectedMatchRevision!: string;
  @IsUUID('4') reportVersionId!: string;
  @IsString() @Matches(revision) expectedReportRevision!: string;
  @IsUUID('4') reviewedScheduleRevisionId!: string;
}
export class StartMatchDto extends ProgressionDto {
  @IsString() actualKickoff!: string;
  @ValidateIf(optional) @IsString() discrepancyReason?: string;
}
export class EndMatchDto extends ProgressionDto {
  @IsString() actualEnd!: string;
}
export class CompletedMatchDto extends StartMatchDto {
  @IsString() actualEnd!: string;
}
export class CorrectMatchTimesDto extends StartMatchDto {
  @ValidateIf(optional) @IsString() actualEnd?: string;
  @IsString() correctionReason!: string;
  @IsString() supportingBasis!: string;
}
export class CreateProgressionCorrectionDto {
  @IsString() @Matches(revision) expectedMatchRevision!: string;
  @IsUUID('4') reviewedScheduleRevisionId!: string;
  @ValidateIf(nullable) @IsUUID('4') reviewedReportVersionId?: string | null;
  @IsIn(['NOT_STARTED', 'IN_PROGRESS']) proposedState!: 'NOT_STARTED' | 'IN_PROGRESS';
  @ValidateIf(nullable) @IsString() proposedKickoff?: string | null;
  @ValidateIf(nullable) @IsString() proposedEnd?: string | null;
  @IsString() correctionReason!: string;
  @IsString() supportingBasis!: string;
}
export class CreateProgressionCorrectionSuccessorDto extends CreateProgressionCorrectionDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsUUID('4') predecessorVersionId!: string;
  @ValidateIf(optional) @IsString() @Matches(revision) expectedRevision?: string;
}
export class SaveProgressionCorrectionDto extends RevisionDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @ValidateIf(optional) @IsString() @Matches(revision) expectedMatchRevision?: string;
  @ValidateIf(optional) @IsUUID('4') reviewedScheduleRevisionId?: string;
  @ValidateIf(nullable) @IsUUID('4') reviewedReportVersionId?: string | null;
  @ValidateIf(optional) @IsIn(['NOT_STARTED', 'IN_PROGRESS']) proposedState?:
    'NOT_STARTED' | 'IN_PROGRESS';
  @ValidateIf(nullable) @IsString() proposedKickoff?: string | null;
  @ValidateIf(nullable) @IsString() proposedEnd?: string | null;
  @ValidateIf(optional) @IsString() correctionReason?: string;
  @ValidateIf(optional) @IsString() supportingBasis?: string;
  @ValidateIf(optional) @IsString() @Matches(digest) reviewedContentDigest?: string;
  @ValidateIf(optional) @IsString() @Matches(digest) reviewedBasisDigest?: string;
}
export class SubmitProgressionCorrectionDto extends SubmitReportDto {}
export class ApproveProgressionCorrectionDto extends ConfirmReportDto {}
export class ProcessProgressionCorrectionDto extends ProcessReportDto {}

export class EligibilityProposalDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @ValidateIf(optional) @IsUUID('4') predecessorVersionId?: string;
  @IsUUID('4') assessedReportVersionId!: string;
  @IsIn(['VERIFIED_NO_IMPACT', 'UC19_REQUIRED', 'UNRESOLVED_OUT_OF_SCOPE'])
  proposedDisposition!: 'VERIFIED_NO_IMPACT' | 'UC19_REQUIRED' | 'UNRESOLVED_OUT_OF_SCOPE';
  @IsString() evidence!: string;
  @IsString() rationale!: string;
}
export class EligibilityReviewDto extends RevisionDto {
  @IsString() @Matches(revision) expectedCaseRevision!: string;
  @IsString() @Matches(digest) reviewedContentDigest!: string;
  @IsString() @Matches(digest) reviewedBasisDigest!: string;
}
export class SaveEligibilityProposalDto extends EligibilityProposalDto {
  @IsString() @Matches(revision) expectedRevision!: string;
  @IsString() @Matches(digest) reviewedContentDigest!: string;
  @IsString() @Matches(digest) reviewedBasisDigest!: string;
}
export class DecideEligibilityReviewDto extends EligibilityReviewDto {
  @IsUUID('4') submittedVersionId!: string;
}
