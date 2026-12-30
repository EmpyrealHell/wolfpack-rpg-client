import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { CommandService } from "src/app/services/command/command-service";
import { AbstractWidgetComponent } from "../abstract/abstract-widget";
import { MatDialog } from "@angular/material/dialog";
import { MatSnackBar } from "@angular/material/snack-bar";
import { Item, ItemQuality, ItemSlot, ItemType } from "./model/item";
import { MatCardContent } from "@angular/material/card";
import { MatRipple } from "@angular/material/core";
import { MatButton } from "@angular/material/button";

/**
 * Widget used to display pet data.
 */
@Component({
  selector: "app-inventory-widget",
  templateUrl: "./inventory.widget.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [MatCardContent, MatRipple, MatButton],
})
export class InventoryWidgetComponent extends AbstractWidgetComponent {
  dialog = inject(MatDialog);
  snackbar = inject(MatSnackBar);

  name = "Inventory";

  inventory: Item[] = [];
  selected: Item | undefined;

  private getItemByName(name: string): Item | undefined {
    const matches = this.inventory.filter((x) => x.name === name);
    if (matches && matches.length > 0) {
      return matches[0];
    }
    return undefined;
  }

  private handleInventory(id: string, subGroups: Map<string, string>[]): void {
    if (id === "compact") {
      for (const sub of subGroups) {
        const newItem = new Item();
        newItem.id = parseInt(sub.get("id") ?? "0");
        if (this.inventory.find((x) => x.id === newItem.id)) {
          continue;
        }
        newItem.index = this.inventory.length + 1;
        newItem.count = parseInt(sub.get("count") ?? "0");
        newItem.max = parseInt(sub.get("max") ?? "0");
        newItem.name = sub.get("name") ?? "";
        newItem.description = sub.get("desc") ?? "";
        newItem.isEquipped = sub.get("equipped") === "E";
        const quality = this.clientDataService?.itemQualities.get(
            parseInt(sub.get("quality") ?? "0")
          ),
          slot = this.clientDataService?.itemSlots.get(
            parseInt(sub.get("slot") ?? "0")
          ),
          type = this.clientDataService?.itemTypes.get(
            parseInt(sub.get("type") ?? "0")
          );
        newItem.quality = quality ?? ItemQuality.default;
        newItem.slot = slot ?? ItemSlot.default;
        newItem.type = type ?? ItemType.default;
        newItem.successChance = parseInt(sub.get("success") ?? "0");
        newItem.xpBonus = parseInt(sub.get("xp") ?? "0");
        newItem.coinBonus = parseInt(sub.get("coin") ?? "0");
        newItem.itemFind = parseInt(sub.get("itemFind") ?? "0");
        newItem.preventDeath = parseInt(sub.get("preventDeath") ?? "0");
        this.inventory.push(newItem);
      }
      if (this.selected) {
        const selectedIndex = this.selected.index,
          selectedName = this.selected.name;
        this.selected = this.inventory.find(
          (item) => item.index === selectedIndex && item.name === selectedName
        );
      }
    }
  }

  private handleEquip(id: string, groups: Map<string, string>): void {
    if (id === "confirmation") {
      const item = this.getItemByName(groups.get("item") ?? "");
      if (item) {
        item.isEquipped = true;
      }
      const toRemove = this.getItemByName(groups.get("unequipped") ?? "");
      if (toRemove) {
        toRemove.isEquipped = false;
      }
    }
  }

  private handleUnequip(id: string, groups: Map<string, string>): void {
    if (id === "confirmation") {
      const item = this.getItemByName(groups.get("item") ?? "");
      if (item) {
        item.isEquipped = false;
      }
    }
  }

  private handleLoot(date: number): void {
    this.inventory = [];
    this.commandService?.sendResponseCommand("inventory", "list", date);
  }

  protected subscribeToResponses(
    id: string,
    commandService: CommandService
  ): void {
    commandService.subscribeToCommand(
      "inventory",
      "list",
      "responses",
      "success",
      id,
      (_name, id, _groups, subGroups, _date) => {
        this.handleInventory(id, subGroups);
      }
    );
    commandService.subscribeToCommand(
      "inventory",
      "equip",
      "responses",
      "success",
      id,
      (_name, id, groups, _subGroups, _date) => {
        this.handleEquip(id, groups);
      }
    );
    commandService.subscribeToCommand(
      "inventory",
      "unequip",
      "responses",
      "success",
      id,
      (_name, id, groups, _subGroups, _date) => {
        this.handleUnequip(id, groups);
      }
    );
    commandService.subscribeToMessage(
      "dungeon",
      "completeLoot",
      id,
      (_name, _id, _groups, _subGroups, date, _isReplay) => {
        this.handleLoot(date);
      }
    );
  }

  protected sendInitialCommands(commandService: CommandService): void {
    commandService.sendInitialCommand("inventory", "list");
  }

  public setSelected(item: Item): void {
    this.selected = item;
  }

  public equipItem(): void {
    this.commandService?.sendCommandWithArguments("inventory", "equip", {
      id: this.selected?.index,
    });
  }

  public unequipItem(): void {
    this.commandService?.sendCommandWithArguments("inventory", "unequip", {
      id: this.selected?.index,
    });
  }
}
