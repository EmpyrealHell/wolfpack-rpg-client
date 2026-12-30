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
import { InventoryWidgetComponent } from './inventory.widget';

describe('InventoryWidgetComponent', () => {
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
      imports: [InventoryWidgetComponent],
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

  function createActivatedWidget(): InventoryWidgetComponent {
    const fixture = TestBed.createComponent(InventoryWidgetComponent),
      widget = fixture.componentInstance;
    widget.clientDataService = clientDataService;
    widget.configManager = configManagerSpy;
    widget.eventSubService = eventSubMock as unknown as EventSubService;
    widget.commandService = commandService;
    widget.onActivate();
    return widget;
  }

  it('should replace inventory items and keep 1-based indices when multiple inventory responses arrive', () => {
    const widget = createActivatedWidget();

    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);

    expect(widget.inventory.length).toBe(3);
    expect(widget.inventory.map(item => item.index)).toEqual([1, 2, 3]);

    widget.setSelected(widget.inventory[1]);
    widget.unequipItem();
    expect(eventSubMock.send).toHaveBeenCalledWith('!unequip 2');
  });

  it('should not duplicate inventory items when replayed after opening after another widget', () => {
    // Prior inventory messages received before InventoryWidgetComponent is opened
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);
    emitBotMessage(inventoryPayload);

    const widget = createActivatedWidget();

    expect(widget.inventory.length).toBe(3);
    expect(widget.inventory.map(item => item.index)).toEqual([1, 2, 3]);
  });

  it('should keep selected referencing the refreshed item after an inventory update', () => {
    const widget = createActivatedWidget();
    emitBotMessage(inventoryPayload);
    widget.setSelected(widget.inventory[1]);

    emitBotMessage(inventoryPayload);
    emitBotMessage('Unequipped Holy Plate.');

    expect(widget.selected).toBe(widget.inventory[1]);
    expect(widget.selected?.isEquipped).toBeFalse();
  });
});
