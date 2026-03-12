import { Bottle, CreateBottleDto } from '../shared/types';
export declare class BottlesService {
    private bottles;
    constructor();
    createBottle(createBottleDto: CreateBottleDto): Promise<Bottle>;
    getAllBottles(): Promise<Bottle[]>;
    getBottleById(id: string): Promise<Bottle | null>;
    updateBottle(id: string, updateBottleDto: Partial<CreateBottleDto>): Promise<Bottle | null>;
    deleteBottle(id: string): Promise<boolean>;
    getCellarStats(): Promise<{
        totalBottles: number;
        totalReferences: number;
        totalValue: number;
        averageConfidence: number;
        byRegion: Record<string, number>;
    }>;
}
