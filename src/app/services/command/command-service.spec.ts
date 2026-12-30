import { TestUtils } from 'src/test/test-utils';
import { CommandService } from './command-service';
import { EventSubService, Message } from '../eventsub/eventsub.service';
import { TestBed } from '@angular/core/testing';

describe('CommandService', () => {
  let eventSubService: EventSubService, service: CommandService;

  beforeAll(async () => {
    eventSubService = TestUtils.spyOnClass(
      EventSubService
    ) as unknown as jasmine.SpyObj<EventSubService>;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CommandService,
        },
        {
          provide: EventSubService,
          useFactory: () => eventSubService,
        },
      ],
    });
    service = TestBed.inject(CommandService);
    service.initialize();
  });

  it('should send chat messages to party', async () => {
    await expect(service.chat).not.toBeUndefined();
    if (service.chat) {
      service.chat.message('test');
      await expect(eventSubService.send).toHaveBeenCalledWith('/p test');
    }
  });

  it('should call a method on a matching message', async () => {
    const callback = {
        fn: (_name: string, _id: string, _groups: Map<string, string>) => {},
      },
      spy = spyOn(callback, 'fn');
    service.subscribeToMessage('party', 'full', 'test', spy);
    service.onIncomingWhisper(
      new Message('Your party is now full.', true, true)
    );
    await expect(spy).toHaveBeenCalled();
  });

  it('should not call a method on a non-matching message', async () => {
    const callback = {
        fn: (_name: string, _id: string, _groups: Map<string, string>) => {},
      },
      spy = spyOn(callback, 'fn');
    service.subscribeToMessage('party', 'full', 'test', spy);
    service.onIncomingWhisper(new Message('Your party is full.', true, true));
    await expect(spy).not.toHaveBeenCalled();
  });

  it('should provide the captured groups', async () => {
    const callback = {
        fn: (
          _name: string,
          _id: string,
          _groups: Map<string, string>,
          _subGroups: Map<string, string>[],
          _date: number
        ) => {},
      },
      spy = spyOn(callback, 'fn');
    service.subscribeToMessage('party', 'declined', 'test', spy);
    const now = Date.now();
    service.onIncomingWhisper(
      new Message('Foo has declined your party invite.', true, true)
    );
    const map = new Map<string, string>();
    map.set('user', 'Foo');
    expect(spy).toHaveBeenCalledWith(
      'message.party.declined',
      'declined',
      map,
      [],
      now
    );
  });

  it('should replay all matching historical messages in chronological order', () => {
    eventSubService.lines = [
      new Message(
        'inventory: 1|1|1|Iron Sword|Blade|E|2|1|1|10|0|0|0|0;',
        false,
        true
      ),
      new Message('Equipped Holy Plate.', false, true),
      new Message(
        'inventory: 1|1|1|Iron Sword|Blade|E|2|1|1|10|0|0|0|0;2|1|1|Holy Plate|Armor|E|2|2|5|0|5|0|0|0;',
        false,
        true
      ),
    ];

    const replayed: string[] = [];
    service.subscribeToCommand(
      'inventory',
      'list',
      'responses',
      'success',
      'history-test',
      (_name, _id, _groups, subGroups) => {
        replayed.push(`list:${subGroups.length}`);
      }
    );
    service.subscribeToCommand(
      'inventory',
      'equip',
      'responses',
      'success',
      'history-test',
      (_name, _id, groups) => {
        replayed.push(`equip:${groups.get('item')}`);
      }
    );

    service.replayHistory('history-test');

    expect(replayed).toEqual(['list:1', 'equip:Holy Plate', 'list:2']);
  });
});
