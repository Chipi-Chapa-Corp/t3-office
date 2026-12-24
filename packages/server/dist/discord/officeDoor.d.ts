import { ActionRowBuilder, ButtonBuilder, type Client, type REST, type RESTPostAPIApplicationCommandsJSONBody } from "discord.js";
export declare const DOOR_COMMANDS: readonly RESTPostAPIApplicationCommandsJSONBody[];
export declare function createDoorMessage(): {
    components: ActionRowBuilder<ButtonBuilder>[];
};
export declare function openOfficeDoor(client: Client): void;
export declare function registerCommands(rest: REST, applicationId: string, guildId: string | undefined, commands: readonly RESTPostAPIApplicationCommandsJSONBody[]): Promise<void>;
