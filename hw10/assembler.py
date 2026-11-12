import sys
import os

COMP_TABLE = {
    "0":   "0101010", "1":   "0111111", "-1":  "0111010",
    "D":   "0001100", "A":   "0110000", "!D":  "0001101",
    "!A":  "0110001", "-D":  "0001111", "-A":  "0110011",
    "D+1": "0011111", "A+1": "0110111", "D-1": "0001110",
    "A-1": "0110010", "D+A": "0000010", "D-A": "0010011",
    "A-D": "0000111", "D&A": "0000000", "D|A": "0010101",
    "M":   "1110000", "!M":  "1110001", "-M":  "1110011",
    "M+1": "1110111", "M-1": "1110010", "D+M": "1000010",
    "D-M": "1010011", "M-D": "1000111", "D&M": "1000000",
    "D|M": "1010101"
}

DEST_TABLE = {
    None:  "000", "M":   "001", "D":   "010", "MD":  "011",
    "A":   "100", "AM":  "101", "AD":  "110", "AMD": "111"
}

JUMP_TABLE = {
    None:  "000", "JGT": "001", "JEQ": "010", "JGE": "011",
    "JLT": "100", "JNE": "101", "JLE": "110", "JMP": "111"
}

def init_symbol_table():
    symbols = {
        "SP": 0, "LCL": 1, "ARG": 2, "THIS": 3, "THAT": 4,
        "SCREEN": 16384, "KBD": 24576
    }
    for i in range(16):
        symbols[f"R{i}"] = i
    return symbols

def clean_lines(raw_lines):
    cleaned = []
    for line in raw_lines:
        # 去除註解與所有空白字元（包含指令中間可能的空格）
        line = line.split("//")[0].replace(" ", "").replace("\t", "").strip()
        if line:
            cleaned.append(line)
    return cleaned

def parse_c_instruction(instruction):
    dest, comp, jump = None, instruction, None
    if "=" in comp:
        dest, comp = comp.split("=", 1)
    if ";" in comp:
        comp, jump = comp.split(";", 1)
    
    return f"111{COMP_TABLE[comp]}{DEST_TABLE[dest]}{JUMP_TABLE[jump]}"

def assemble_file(input_path):
    output_path = os.path.splitext(input_path)[0] + ".hack"
    with open(input_path, "r", encoding="utf-8") as f:
        lines = clean_lines(f.readlines())

    symbols = init_symbol_table()
    
    # 第一階段：掃描標籤 (LABEL)
    instructions = []
    rom_address = 0
    for line in lines:
        if line.startswith("(") and line.endswith(")"):
            symbols[line[1:-1]] = rom_address
        else:
            instructions.append(line)
            rom_address += 1

    # 第二階段：翻譯 A 指令與 C 指令
    machine_code = []
    next_var_address = 16
    for inst in instructions:
        if inst.startswith("@"):
            symbol = inst[1:]
            if symbol.isdigit():
                address = int(symbol)
            else:
                if symbol not in symbols:
                    symbols[symbol] = next_var_address
                    next_var_address += 1
                address = symbols[symbol]
            machine_code.append(f"0{address:015b}")
        else:
            machine_code.append(parse_c_instruction(inst))

    with open(output_path, "w", encoding="utf-8") as f:
        for code in machine_code:
            f.write(code + "\n")
    
    print(f"[完成] {input_path} -> {output_path} ({len(machine_code)} 行)")

def main():
    # 若未指定路徑，預設處理當前目錄或 '06' 資料夾
    target = sys.argv[1] if len(sys.argv) > 1 else ("06" if os.path.exists("06") else ".")

    if os.path.isfile(target):
        assemble_file(target)
    elif os.path.isdir(target):
        for root, _, files in os.walk(target):
            for file in sorted(files):
                if file.endswith(".asm"):
                    assemble_file(os.path.join(root, file))
    else:
        print(f"找不到路徑: {target}")

if __name__ == "__main__":
    main()