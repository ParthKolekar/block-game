import type { ColorKey } from '../../shared/types';

export type PartKey = 'gear' | 'plate' | 'rod' | 'bolt' | 'spring' | 'coil' | 'chip';

export type RobotSide = 'top-left' | 'top-right' | 'left-top' | 'right-top';

export interface PartDefinition {
  key: PartKey;
  label: string;
  color: ColorKey;
}

export interface MachineRecipe {
  id: number;
  name: string;
  /** Visual robot chassis tier (0 = compact, 1 = industrial, 2 = heavy). */
  frameTier: 0 | 1 | 2;
  /** 1-based stage band used to progress complexity smoothly across 40 customers. */
  band: 1 | 2 | 3 | 4 | 5;
  /** Part requirements whose total sum is strictly in [2, 5]. */
  parts: Partial<Record<PartKey, number>>;
}

export interface RobotOrderItem {
  part: PartKey;
  required: number;
  delivered: number;
}

export interface RobotOrder {
  recipe: MachineRecipe;
  items: RobotOrderItem[];
}

export interface SupplyCrateSpec {
  part: PartKey;
  quantity: number;
}

export interface AssemblrResultData {
  won: boolean;
  customersServed: number;
  totalCustomers: number;
  partsDelivered: number;
  elapsedSeconds: number;
}
