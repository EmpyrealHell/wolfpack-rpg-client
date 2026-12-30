import { TestBed, waitForAsync } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ClientDataService } from 'src/app/services/client-data/client-data-service';
import { CommandService } from 'src/app/services/command/command-service';
import { Config } from 'src/app/services/data/config-data';
import { ConfigManager } from 'src/app/services/data/config-manager';
import {
  EventSubService,
  Message,
} from 'src/app/services/eventsub/eventsub.service';
import { TestUtils } from 'src/test/test-utils';
import { CharacterWidgetComponent } from './character.widget';
import { ItemSlot } from '../inventory/model/item';

describe('CharacterWidgetComponent', () => {
  let commandService: CommandService,
    clientDataService: ClientDataService,
    configManagerSpy: jasmine.SpyObj<ConfigManager>,
    eventSubMock: {
      lines: Message[];
      messageQueue: { queuedMessages: string[] };
      register: jasmine.Spy;
      send: jasmine.Spy;
    },
    registeredCallback: ((message: Message) => void) | undefined;

  const clientDataPayload =
      '1|Uncommon|#FFFFFF;2|Rare|#6495ED;3|Epic|#9932CC;4|Artifact|#FFA500&1|Warrior;2|Mage;3|Rogue;4|Ranger;5|Cleric&1|Weapon|1;2|Armor|1;3|Trinket|2;4|Other|0&1|Warrior|10||5|2|;2|Mage|2|5||10|;3|Rogue||2|10|5|;4|Ranger|5|10|2||;5|Cleric|2|2|2|2|10&2:1|3:2|4:3|5:4|6:5&5|Legendary|#B22222&|Normal',
    inventoryPayload =
      'inventory: 1|1|1|Iron Sword|A sturdy blade.|E|2|1|1|10|5|0|0|0;2|1|1|Holy Plate|Blessed armor.|E|2|2|5|0|5|5|5|10;3|1|1|Faithsteel Armor|Heavy armor.||3|2|5|5|5|5|5|15;';

  function emitBotMessage(text: string): void {
    const message = new Message(text, false, true);
    eventSubMock.lines.push(message);
    if (registeredCallback) {
      registeredCallback(message);
    }
  }

  beforeEach(waitForAsync(async () => {
    registeredCallback = undefined;
    eventSubMock = {
      lines: [],
      messageQueue: { queuedMessages: [] },
      register: jasmine
        .createSpy('register')
        .and.callFake((_id: string, cb: (message: Message) => void) => {
          registeredCallback = cb;
        }),
      send: jasmine.createSpy('send').and.callFake((text: string) => {
        eventSubMock.lines.push(new Message(text, true, true));
      }),
    };

    configManagerSpy = TestUtils.spyOnClass(
      ConfigManager
    ) as unknown as jasmine.SpyObj<ConfigManager>;
    const config = new Config();
    config.authentication.user = 'testuser';
    config.authentication.token = 'token';
    configManagerSpy.getConfig.and.returnValue(config);

    await TestBed.configureTestingModule({
      imports: [CharacterWidgetComponent],
      providers: [
        CommandService,
        ClientDataService,
        { provide: EventSubService, useValue: eventSubMock },
        { provide: ConfigManager, useValue: configManagerSpy },
        {
          provide: MatDialog,
          useValue: jasmine.createSpyObj('MatDialog', ['open']),
        },
        {
          provide: MatSnackBar,
          useValue: jasmine.createSpyObj('MatSnackBar', ['open']),
        },
      ],
    }).compileComponents();

    commandService = TestBed.inject(CommandService);
    clientDataService = TestBed.inject(ClientDataService);
    clientDataService.initialize();
    emitBotMessage(`cd: ${clientDataPayload}`);
  }));

  function createActivatedWidget(): CharacterWidgetComponent {
    const fixture = TestBed.createComponent(CharacterWidgetComponent),
      widget = fixture.componentInstance;
    widget.clientDataService = clientDataService;
    widget.configManager = configManagerSpy;
    widget.eventSubService = eventSubMock as unknown as EventSubService;
    widget.commandService = commandService;
    widget.onActivate();
    return widget;
  }

  it('should not duplicate equipped items or stats when multiple inventory responses arrive', () => {
    const widget = createActivatedWidget();

    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);

    const weaponSlot = clientDataService.itemSlots.get(1) as ItemSlot,
      armorSlot = clientDataService.itemSlots.get(2) as ItemSlot;

    expect(widget.data.inventory.length).toBe(3);
    expect(widget.getItemsInSlot(weaponSlot).length).toBe(1);
    expect(widget.getItemsInSlot(armorSlot).length).toBe(1);
    expect(widget.getSuccessChance()).toBe(10);
    expect(widget.getXpBonus()).toBe(10);
    expect(widget.getCoinBonus()).toBe(5);
    expect(widget.getItemFind()).toBe(5);
    expect(widget.getPreventDeath()).toBe(10);
  });

  it('should not duplicate equipped items when replaying history across widget recreations', () => {
    createActivatedWidget();
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);

    // Simulates WidgetContainerComponent.resetLayout() recreating widgets (e.g. opening Inventory)
    const recreated = createActivatedWidget(),
      weaponSlot = clientDataService.itemSlots.get(1) as ItemSlot,
      armorSlot = clientDataService.itemSlots.get(2) as ItemSlot;

    expect(recreated.data.inventory.length).toBe(3);
    expect(recreated.getItemsInSlot(weaponSlot).length).toBe(1);
    expect(recreated.getItemsInSlot(armorSlot).length).toBe(1);
    expect(recreated.getSuccessChance()).toBe(10);
  });
});
