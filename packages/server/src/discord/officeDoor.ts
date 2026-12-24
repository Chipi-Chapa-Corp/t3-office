import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  type ButtonInteraction,
  ButtonStyle,
  type Client,
  type CommandInteraction,
  ContextMenuCommandBuilder,
  Events,
  MessageFlags,
  type REST,
  type RESTGetAPIApplicationCommandsResult,
  type RESTPostAPIApplicationCommandsJSONBody,
  Routes,
  SlashCommandBuilder,
} from "discord.js";

const ENTER_OFFICE = "Войти в офис";
const DOOR_COMMAND = "office";
const DOOR_BUTTON = "enter-office";

export const DOOR_COMMANDS: readonly RESTPostAPIApplicationCommandsJSONBody[] = [
  new ContextMenuCommandBuilder().setName(ENTER_OFFICE).setType(ApplicationCommandType.User).toJSON(),
  new SlashCommandBuilder().setName(DOOR_COMMAND).setDescription(ENTER_OFFICE).toJSON(),
];

export function createDoorMessage() {
  const button = new ButtonBuilder().setCustomId(DOOR_BUTTON).setLabel(ENTER_OFFICE).setEmoji("🚪").setStyle(ButtonStyle.Primary);
  return { components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)] };
}

async function enterOffice(interaction: CommandInteraction | ButtonInteraction): Promise<void> {
  try {
    await interaction.launchActivity();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[t3-office:door] Discord did not open the office: ${reason}\n`);
    await interaction.reply({ content: `Discord не открыл офис: ${reason}`, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}

export function openOfficeDoor(client: Client): void {
  client.on(Events.InteractionCreate, (interaction) => {
    const isAtDoor =
      (interaction.isUserContextMenuCommand() && interaction.commandName === ENTER_OFFICE) ||
      (interaction.isChatInputCommand() && interaction.commandName === DOOR_COMMAND) ||
      (interaction.isButton() && interaction.customId === DOOR_BUTTON);
    if (isAtDoor) void enterOffice(interaction);
  });
}

export async function registerCommands(
  rest: REST,
  applicationId: string,
  guildId: string | undefined,
  commands: readonly RESTPostAPIApplicationCommandsJSONBody[],
): Promise<void> {
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(applicationId, guildId), { body: commands });
    return;
  }
  const route = Routes.applicationCommands(applicationId);
  const registered = (await rest.get(route)) as RESTGetAPIApplicationCommandsResult;
  const launchers = registered.filter(({ type }) => type === ApplicationCommandType.PrimaryEntryPoint);
  await rest.put(route, { body: [...launchers, ...commands] });
}
