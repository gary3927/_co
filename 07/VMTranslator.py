import sys
import os

label_counter = 0

def translate_line(line, filename):
    global label_counter
    line = line.split('//')[0].strip()
    if not line:
        return ""

    parts = line.split()
    cmd = parts[0]
    asm = [f"// {line}"]

    # 記憶體區段符號對照表
    seg_map = {"local": "LCL", "argument": "ARG", "this": "THIS", "that": "THAT"}

    if cmd == "push":
        segment = parts[1]
        index = parts[2]

        if segment == "constant":
            asm += [f"@{index}", "D=A"]
        elif segment in seg_map:
            asm += [f"@{seg_map[segment]}", "D=M", f"@{index}", "A=D+A", "D=M"]
        elif segment == "temp":
            asm += [f"@{5 + int(index)}", "D=M"]
        elif segment == "pointer":
            target = "THIS" if index == "0" else "THAT"
            asm += [f"@{target}", "D=M"]
        elif segment == "static":
            asm += [f"@{filename}.{index}", "D=M"]

        # 統一將 D 推入堆疊頂端並將 SP + 1
        asm += ["@SP", "A=M", "M=D", "@SP", "M=M+1"]

    elif cmd == "pop":
        segment = parts[1]
        index = parts[2]

        if segment in seg_map:
            # 1. 先算好目標位址存入 R13
            asm += [f"@{seg_map[segment]}", "D=M", f"@{index}", "D=D+A", "@R13", "M=D"]
            # 2. 從堆疊頂端取出值放入 R13 指向的位址
            asm += ["@SP", "AM=M-1", "D=M", "@R13", "A=M", "M=D"]
        elif segment == "temp":
            asm += ["@SP", "AM=M-1", "D=M", f"@{5 + int(index)}", "M=D"]
        elif segment == "pointer":
            target = "THIS" if index == "0" else "THAT"
            asm += ["@SP", "AM=M-1", "D=M", f"@{target}", "M=D"]
        elif segment == "static":
            asm += ["@SP", "AM=M-1", "D=M", f"@{filename}.{index}", "M=D"]

    # --- 雙元運算 ---
    elif cmd in ("add", "sub", "and", "or"):
        op_map = {"add": "M=D+M", "sub": "M=M-D", "and": "M=D&M", "or": "M=D|M"}
        asm += ["@SP", "AM=M-1", "D=M", "A=A-1", op_map[cmd]]

    # --- 一元運算 ---
    elif cmd in ("neg", "not"):
        op_map = {"neg": "M=-M", "not": "M=!M"}
        asm += ["@SP", "A=M-1", op_map[cmd]]

    # --- 比較運算 ---
    elif cmd in ("eq", "gt", "lt"):
        jmp_map = {"eq": "JEQ", "gt": "JGT", "lt": "JLT"}
        uid = label_counter
        label_counter += 1
        asm += [
            "@SP", "AM=M-1", "D=M", "A=A-1", "D=M-D",
            f"@TRUE_{uid}", f"D;{jmp_map[cmd]}",
            "@SP", "A=M-1", "M=0",
            f"@END_{uid}", "0;JMP",
            f"(TRUE_{uid})", "@SP", "A=M-1", "M=-1",
            f"(END_{uid})"
        ]

    return "\n".join(asm) + "\n"

def main():
    input_path = sys.argv[1]
    output_path = input_path.replace(".vm", ".asm")
    # 取得純檔名（不含副檔名與路徑），給 static 變數使用
    filename = os.path.splitext(os.path.basename(input_path))[0]

    with open(input_path, 'r', encoding='utf-8') as f_in:
        lines = f_in.readlines()

    with open(output_path, 'w', encoding='utf-8') as f_out:
        for line in lines:
            asm_code = translate_line(line, filename)
            if asm_code:
                f_out.write(asm_code)

    print(f"成功產生: {output_path}")

if __name__ == "__main__":
    main()