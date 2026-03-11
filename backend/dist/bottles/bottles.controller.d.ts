import { BottlesService } from './bottles.service';
import { CreateBottleDto, Bottle } from '../shared/types';
export declare class BottlesController {
    private readonly bottlesService;
    constructor(bottlesService: BottlesService);
    createBottle(createBottleDto: CreateBottleDto): Promise<Bottle>;
    getAllBottles(): Promise<Bottle[]>;
    getCellarStats(): Promise<{
        totalBottles: number;
        totalReferences: number;
        totalValue: number;
        averageConfidence: number;
        byRegion: Record<string, number>;
    }>;
    getBottleById(id: string): Promise<Bottle>;
    updateBottle(id: string, updateBottleDto: Partial<CreateBottleDto>): Promise<Bottle>;
    deleteBottle(id: string): Promise<{
        message: string;
    }>;
}
