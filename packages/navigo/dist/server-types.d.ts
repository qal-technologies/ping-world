export type BotClassification = "search_engine" | "ai_crawler" | "social_crawler" | "unknown_bot" | "human";
export interface BotDetectionResult {
    readonly isBot: boolean;
    readonly classification: BotClassification;
    readonly botName?: string;
    readonly shouldIndex: boolean;
    readonly shouldFollow: boolean;
    readonly isAiAgent: boolean;
    readonly anomalyScore: number;
    readonly reasons: readonly string[];
}
//# sourceMappingURL=server-types.d.ts.map