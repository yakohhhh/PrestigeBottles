import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';
import {
  BottleCondition,
  CAPSULE_CONDITIONS,
  CapsuleCondition,
  LABEL_CONDITIONS,
  LabelCondition,
  STORAGE_HISTORIES,
  StorageHistory,
  ULLAGE_LEVELS,
  UllageLevel,
} from '../../shared/types';

export class BottleConditionDto implements BottleCondition {
  @IsOptional()
  @IsIn(ULLAGE_LEVELS)
  ullage?: UllageLevel;

  @IsOptional()
  @IsBoolean()
  owc?: boolean;

  @IsOptional()
  @IsIn(LABEL_CONDITIONS)
  labelCondition?: LabelCondition;

  @IsOptional()
  @IsIn(CAPSULE_CONDITIONS)
  capsuleCondition?: CapsuleCondition;

  @IsOptional()
  @IsIn(STORAGE_HISTORIES)
  storageHistory?: StorageHistory;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-5)
  @Max(40)
  storageTemperature?: number;
}
